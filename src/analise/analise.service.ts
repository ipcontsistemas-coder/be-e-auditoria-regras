import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProdutosRegrasNcm } from '../regras/entities/produtos-tributaveis-regras-ncm.entity';
import { RegrasTributosEstadual } from '../regras/entities/regras-tributos-estaduais.entity';
import { RegrasTributosNacional } from '../regras/entities/regras-tributos-nacional.entity';
import { AnaliseNota } from './entities/analise-nota.entity';
import { AnaliseNotaItens } from './entities/analise-nota-itens.entity';
import { AnaliseEmpresa } from './entities/analise-empresa.entity';
import regrasUfOrigDest from './entities/regras-uf-orig-dest.json';
import { NfeDados } from 'src/empresa/entities/nfe-dados.entity';
import { NfeItens } from 'src/empresa/entities/nfe-itens.entity';
import { Empresas } from 'src/empresa/entities/empresas.entity';
import { ProdutosRegrasGtin } from '../regras/entities/gtin-produtos-tributaveis-regras-ncm.entity';
import { GtinRegrasTributosEstadual } from '../regras/entities/gtin-regras-tributos-estaduais.entity';
import { GtinRegrasTributosNacional } from '../regras/entities/gtin-regras-tributos-nacional.entity';
import { RegrasService } from '../regras/regras.service';

@Injectable()
export class AnaliseService {
  private readonly logger = new Logger(AnaliseService.name);
  private rulesCache: Map<string, ProdutosRegrasGtin> = new Map();

  constructor(
    @InjectRepository(NfeDados)
    private nfeDadosRepository: Repository<NfeDados>,
    @InjectRepository(NfeItens)
    private nfeItensRepository: Repository<NfeItens>,
    @InjectRepository(ProdutosRegrasNcm)
    private produtosRegrasRepository: Repository<ProdutosRegrasNcm>,
    @InjectRepository(RegrasTributosEstadual)
    private regrasTributosEstadualRepository: Repository<RegrasTributosEstadual>,
    @InjectRepository(RegrasTributosNacional)
    private regrasTributosNacionalRepository: Repository<RegrasTributosNacional>,
    @InjectRepository(AnaliseNota)
    private analiseNotaRepository: Repository<AnaliseNota>,
    @InjectRepository(AnaliseNotaItens)
    private analiseNotaItensRepository: Repository<AnaliseNotaItens>,
    @InjectRepository(AnaliseEmpresa)
    private analiseEmpresaRepository: Repository<AnaliseEmpresa>,   
    @InjectRepository(ProdutosRegrasGtin)
    private produtosRegrasGtinRepository: Repository<ProdutosRegrasGtin>,
   private regrasService: RegrasService,
  ) { }

  /**
   * Processa notas pendentes com análise de conformidade tributária
   */
  async processarNotasPendentes(
    cnpjEmpresa?: string,
  ): Promise<{ totalNotas: number; processadas: number; erros: number }> {
    try {
      const notas = await this.nfeDadosRepository.find({
        relations: {
          empresa: true,
          itens: true,
        },
        where: {
          processada: false,
          empresa: cnpjEmpresa ? { cnpj: cnpjEmpresa } : undefined,
        }
      });

      this.logger.log(`Iniciando processamento de ${notas.length} notas pendentes`);
      let processadas = 0;
      let erros = 0;

      for (const nota of notas) {
        try {
          await this.analisarNota(nota);
          processadas++;
        } catch (error) {
          this.logger.error(
            `Erro ao analisar nota ${nota.chaveAcesso}: ${error.message}`,
          );
          erros++;
        }
      }

      this.logger.log(
        `Processamento finalizado: ${processadas} processadas, ${erros} erros`,
      );

      return {
        totalNotas: notas.length,
        processadas,
        erros,
      };
    } catch (error) {
      this.logger.error(`Erro geral na análise: ${error.message}`);
      throw error;
    }
  }

  /**
   * Analisa uma nota individual
   */
  private async analisarNota(nota: NfeDados): Promise<void> {
    // Buscar ou criar registro de AnaliseEmpresa
    let analiseEmpresa = await this.analiseEmpresaRepository.findOne({
      where: { empresa: { id: nota.empresa.id } },
    });

    if (!analiseEmpresa) {
      analiseEmpresa = await this.analiseEmpresaRepository.save({
        empresa: nota.empresa,
        totalNotasAnalisadas: 0,
        totalDiferencaIcms: 0,
        totalDiferencaPis: 0,
        totalDiferencaCofins: 0,
        totalDiferenca: 0,
      });
      this.logger.debug(`AnaliseEmpresa criada com ID: ${analiseEmpresa.id} para empresa ${nota.empresa.id}`);
    }

    // Buscar ou criar registro de análise
    let analiseNota = await this.analiseNotaRepository.findOne({
      where: { chaveAcesso: nota.chaveAcesso },
      relations: ['itens'],
    });

    if (!analiseNota) {
      analiseNota = await this.analiseNotaRepository.save({
        chaveAcesso: nota.chaveAcesso,
        analiseEmpresa: analiseEmpresa,
        nfeDados: nota,
        ufOrigem: nota.ufOrigem,
        ufDestino: nota.ufDestino,
        valorTotalNota: nota.valorTotal,
        quantidadeItensAnalisados: 0,
        status: 'PENDENTE',
      });
      this.logger.debug(`AnaliseNota criada com ID: ${analiseNota.id} para chave ${nota.chaveAcesso}`);
    }

    // Processar itens pendentes
    const itensPendentes = nota.itens.filter(
      (item) => item.situacao === 'PENDENTE',
    );
    //this.logger.debug(`Processando ${itensPendentes.length} itens pendentes na nota ${nota.chaveAcesso}`);
    const itensAnaliseToSave: AnaliseNotaItens[] = [];
    let todosCodigosBarras = itensPendentes.map(item => item.codigoBarras);
    // unique
    todosCodigosBarras = [...new Set(todosCodigosBarras)];

    await this.loadRulesGtinInCache(todosCodigosBarras)
    const ncmItenAnalisar: NfeItens[] = [];
    for (const item of itensPendentes) {
      let analiseItem = await this.analisarItemGtin(item, nota, analiseNota);
      if (!analiseItem) {
        ncmItenAnalisar.push(item);
      }else{
       itensAnaliseToSave.push(analiseItem);
      }
    }
    if(ncmItenAnalisar.length > 0){
      // TODO: salvar todas as regras de produtos por ncm no cache
      for (const item of ncmItenAnalisar) {
        let analiseItem = await this.analisarItemNcm(item, nota, analiseNota);
        if (analiseItem){
          itensAnaliseToSave.push(analiseItem);
        }        
      }
    }

    // Salvar todos os itens de análise em uma única operação
    await this.salvarAnaliseItem(analiseNota, itensAnaliseToSave);

    // Verificar se todos os itens foram processados
    const todosItens = nota.itens;
    const todosProcessados = todosItens.every(
      (item) => item.situacao === 'ANALISADO' || item.situacao === 'IGNORADO',
    );

    // Calcular totais da nota
    analiseNota = await this.calcTotaisNota(analiseNota, todosItens);

    //this.logger.debug(`Totais da nota - ICMS: ${analiseNota.totalDiferencaIcms}, PIS: ${analiseNota.totalDiferencaPis}, COFINS: ${analiseNota.totalDiferencaCofins}, Total: ${analiseNota.totalDiferenca}`);

    await this.analiseNotaRepository.save(analiseNota);

    // Marcar nota como processada
    if (todosProcessados) {
      nota.processada = true;
      nota.processadaAt = new Date();
      await this.nfeDadosRepository.save(nota);
    }

    this.logger.log(
      `Nota ${nota.chaveAcesso} processada com status ${analiseNota.status}`,
    );
  }

  private async analisarItemGtin(item: NfeItens, nota: NfeDados, analiseNota: AnaliseNota): Promise<AnaliseNotaItens | null> {
    // Buscar ou criar análise do item
    let analiseItem = await this.analiseNotaItensRepository.findOne({
      where: { nfeItem: { id: item.id } },
    });

    if (!analiseItem) {
      analiseItem = await this.analiseNotaItensRepository.create({        
        analiseNota,
        nfeItem: item,
        ncm: item.ncm,
        ufOrigem: nota.ufOrigem,
        ufDestino: nota.ufDestino,
        valorTotalItem: item.valorTotal,
        cstIcmsPago: item.cstIcms,
        baseCalcIcmsPago: item.baseCalcIcms,
        aliqIcmsPago: item.aliqIcms,
        valorIcmsPago: item.valorIcms,
        cstPisPago: item.cstPis,
        valorPisPago: item.valorPis,
        cstCofinsPago: item.cstCofins,
        valorCofinsPago: item.valorCofins,
      });
    }
    // Verificar se o produto está no cache
    const produto = this.rulesCache.get(item.codigoBarras);
    if (!produto) {
      return null;
    }   
    // Calcular regras
    analiseItem = await this.calcularRegras(analiseItem, item, nota, produto);

    return analiseItem;
  }

  /**
   * Analisa um item individual da nota
   */
  private async analisarItemNcm(
    item: NfeItens,
    nota: NfeDados,
    analiseNota: AnaliseNota,
  ): Promise<AnaliseNotaItens | null> {
    // Buscar ou criar análise do item
    let analiseItem = await this.analiseNotaItensRepository.findOne({
      where: { nfeItem: { id: item.id } },
    });

    if (!analiseItem) {
      analiseItem = await this.analiseNotaItensRepository.create({
        analiseNota,
        nfeItem: item,
        ncm: item.ncm,
        ufOrigem: nota.ufOrigem,
        ufDestino: nota.ufDestino,
        valorTotalItem: item.valorTotal,
        cstIcmsPago: item.cstIcms,
        baseCalcIcmsPago: item.baseCalcIcms,
        aliqIcmsPago: item.aliqIcms,
        valorIcmsPago: item.valorIcms,
        cstPisPago: item.cstPis,
        valorPisPago: item.valorPis,
        cstCofinsPago: item.cstCofins,
        valorCofinsPago: item.valorCofins,
      });
      //this.logger.debug(`AnaliseNotaItens criada com ID: ${analiseItem.id}`);
    }   

    // Buscar produto e regras
    const produto = await this.produtosRegrasRepository.findOne({
      where: { ncm: item.ncm },
      relations: ['regrasTributosEstaduais', 'regrasTributosNacionais'],
    });

    // Se não encontrou o produto, manter como pendente
    if (!produto) {
      // TODO: Mudar para buscar na api
      item.situacao = 'ANALISE_MANUAL';
      await this.nfeItensRepository.save(item);
      this.logger.warn(`NCM ${item.ncm} não encontrado na base`);
      return null;
    }

    // Verificar se tem mais de 1 regra estadual ou federal
    if (
      produto.quantidadeRegrasFederais > 1 ||
      produto.quantidadeRegrasEstaduais > 1
    ) {
      item.situacao = 'ANALISE_MANUAL';
      await this.nfeItensRepository.save(item);
      // this.logger.log(
      //   `Item do NCM ${item.ncm} marcado para análise manual (múltiplas regras)`,
      // );
      return null;
    }
    // Buscar regra da UF da empresa
    // TODO: Mudar para regra de UF de origem/destino com fallback na api
   
    analiseItem = await this.calcularRegras(analiseItem, item, nota, produto);
    //this.logger.debug(`Regra estadual para produto ${produto.ncm} na UF TO:`, regra);

    // Retornar item de análise para ser salvo no final
    return analiseItem;
  }

  private async calcularRegras(analiseItem: AnaliseNotaItens, item: NfeItens, nota: NfeDados, produto: ProdutosRegrasNcm): Promise<AnaliseNotaItens> {
    const regra = await this.regrasTributosEstadualRepository.findOne({
      where: {
        produto: { id: produto.id },
        uf: 'TO', // Usar UF de destino como fallback
      },
    });

    if (!regra || !regra.aliqIcms) {
      analiseItem.diferencaIcms = 0 - Number(analiseItem.valorIcmsPago);
      analiseItem.valorIcmsCorreto = 0;
      analiseItem.aliqIcmsCorreto = 0;
      analiseItem.redBcIcmsCorreto = 0;

      //this.logger.debug(`Sem regra ICMS para NCM ${item.ncm}`);
    } else {
      try {
        // Calcular ICMS
        this.calcularIcms(
          item,
          analiseItem,
          nota,
          regra,
        );
      } catch (error) {
        this.logger.error(`Erro ao calcular ICMS para item ${item.id}: ${error.message}`);
      }
    }

    if(analiseItem.diferencaIcms < 1){
      // ajustar para zero diferenças mínimas
      analiseItem.diferencaIcms = 0;
      analiseItem.valorIcmsCorreto = analiseItem.valorIcmsPago;
      analiseItem.aliqIcmsCorreto = item.aliqIcms;
    }

    // Buscar regra nacional para PIS e COFINS
    const regraNacional = await this.regrasTributosNacionalRepository.findOne({
      where: {
        produto: { id: produto.id },
      },
    });

    if (!regraNacional || !regraNacional.aliqPis) {
      analiseItem.diferencaPis = 0;
      //this.logger.debug(`Sem regra PIS para NCM ${item.ncm}`);
    } else {
      try {
        // Calcular PIS
        this.calcularPis(item, analiseItem, nota, regraNacional);
      } catch (error) {
        this.logger.error(`Erro ao calcular PIS para item ${item.id}: ${error.message}`);
      }
    }

    if (!regraNacional || !regraNacional.aliqCofins) {
      analiseItem.diferencaCofins = 0;
      //this.logger.debug(`Sem regra COFINS para NCM ${item.ncm}`);
    } else {
      try {
        // Calcular COFINS
        this.calcularCofins(item, analiseItem, nota, regraNacional);
      } catch (error) {
        this.logger.error(`Erro ao calcular COFINS para item ${item.id}: ${error.message}`);
      }
    }
    if(analiseItem.diferencaCofins + analiseItem.diferencaPis < 1){
      // ajustar para zero diferenças mínimas
      analiseItem.diferencaCofins = 0;
      analiseItem.diferencaPis = 0;
      analiseItem.valorCofinsCorreto = analiseItem.valorCofinsPago;
      analiseItem.valorPisCorreto = analiseItem.valorPisPago;
      analiseItem.aliqCofinsCorreto = item.aliqCofins;
      analiseItem.aliqPisCorreto = item.aliqPis;
    }

    this.logger.debug(`Análise do item ${item.id} (GTIN) concluída - Diferenças: ICMS=${analiseItem.diferencaIcms}, PIS=${analiseItem.diferencaPis}, COFINS=${analiseItem.diferencaCofins}`);

    // Calcular total de diferenças
    analiseItem.totalDiferenca =
      (analiseItem.diferencaIcms || 0) +
      (analiseItem.diferencaPis || 0) +
      (analiseItem.diferencaCofins || 0);

    analiseItem.conformidade =
      analiseItem.totalDiferenca === 0;

    item.situacao = 'ANALISADO';
    await this.nfeItensRepository.save(item);

    return analiseItem;
  }
  /**
   * Salva os itens de análise em uma única operação em massa
   */
  private async salvarAnaliseItem(
    analiseNota: AnaliseNota,
    analiseItens: AnaliseNotaItens[],
  ): Promise<void> {
    try {
      // Atribuir analiseNota a todos os itens
      const itensComAnalise = analiseItens.map(item => ({
        ...item,
        analiseNota: analiseNota,
      }));

      // Salvar todos os itens em uma única operação
      const itensSalvos = await this.analiseNotaItensRepository.save(itensComAnalise);
      this.logger.debug(`${itensSalvos.length} itens de análise salvos com sucesso em uma única operação`);
    } catch (error) {
      this.logger.error(`Erro ao salvar análises: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Calcula ICMS correto e diferença
   */
  private calcularIcms(
    item: NfeItens,
    analiseItem: AnaliseNotaItens,
    nota: NfeDados,
    regra: RegrasTributosEstadual,
  ): void {
    //this.logger.debug(`========> Calculando ICMS para item ${item.id} ${item.descricao} (CST: ${item.cstIcms})`);

    // ICMS é calculado apenas para CST 00, 10 ou 20
    const cstValidos = ['00', '10', '20'];
    if (!cstValidos.includes(item.cstIcms)) {
      analiseItem.diferencaIcms = 0;
      analiseItem.valorIcmsCorreto = 0;
      analiseItem.aliqIcmsCorreto = 0;
      analiseItem.redBcIcmsCorreto = 0;
      //this.logger.debug(`CST ${item.cstIcms} não precisa cálculo ICMS`);
      return;
    }

    let aliqCorreto = 0;
    let redBcCorreto = 0;

    if (nota.ufOrigem === nota.ufDestino) {
      // UF origem = UF destino, usar a regra estadual
      if (regra) {
        //this.logger.debug(`Usando regra estadual para UF ${nota.ufDestino}`);
        aliqCorreto = regra.aliqIcms || 0;
        redBcCorreto = regra.redBcIcms || 0;
      }
    } else {
      // UF origem ≠ UF destino, usar lógica do JSON
      const padraoUf = (regrasUfOrigDest as any[]).find(
        (r) => r.ufOrigem === nota.ufOrigem && r.ufDestino === nota.ufDestino,
      );

      if (!padraoUf) {
        // UF origem não consta no JSON
        aliqCorreto = 12;
      } else {
        // UF origem consta, verificar se UF destino também consta
        const contemDestino = (regrasUfOrigDest as any[]).some(
          (r) =>
            r.ufOrigem === nota.ufOrigem &&
            r.ufDestino === nota.ufDestino,
        );
        if (contemDestino) {
          aliqCorreto = 12;
        } else {
          aliqCorreto = 7;
        }
      }
    }

    analiseItem.aliqIcmsCorreto = aliqCorreto;
    analiseItem.redBcIcmsCorreto = redBcCorreto;

    // Calcular valor ICMS correto
    const baseAjustada =
      item.baseCalcIcms * ((100 - redBcCorreto) / 100);
    analiseItem.valorIcmsCorreto = baseAjustada * (aliqCorreto / 100);

    //this.logger.debug(`ICMS Pago: ${item.valorIcms}, ICMS Correto: ${analiseItem.valorIcmsCorreto}`);
    //this.logger.debug(`Aliq Pago: ${item.aliqIcms}, Aliq Correta: ${analiseItem.aliqIcmsCorreto}, Red BC Correta: ${analiseItem.redBcIcmsCorreto}`);
    //this.logger.debug(`Base Calc Pago: ${item.baseCalcIcms}, Base Calc Ajustada: ${baseAjustada}`);
    //this.logger.debug(`Cálculo: ${item.valorIcms} - ${analiseItem.valorIcmsCorreto} = ${(item.valorIcms || 0) - analiseItem.valorIcmsCorreto}`);

    // Diferença
    analiseItem.diferencaIcms =
      (item.valorIcms || 0) - Number(analiseItem.valorIcmsCorreto);

    //this.logger.debug(`Diferença ICMS final: ${analiseItem.diferencaIcms}`);
  }

  /**
   * Calcula PIS correto e diferença
   */
  private calcularPis(
    item: NfeItens,
    analiseItem: AnaliseNotaItens,
    nota: NfeDados,
    regraNacional: RegrasTributosNacional,
  ): void {
    //this.logger.debug(`Calculando PIS para item ${item.id} (CST: ${item.cstPis})`);

    // PIS é calculado apenas para CST saída 01 ou 02
    const cstValidos = ['01', '02'];
    if (!cstValidos.includes(item.cstPis)) {
      analiseItem.diferencaPis = 0;
      analiseItem.valorPisCorreto = 0;
      analiseItem.aliqPisCorreto = 0;
      //this.logger.debug(`CST ${item.cstPis} não precisa cálculo PIS`);
      return;
    }

    if (!regraNacional || !regraNacional.aliqPis) {
      analiseItem.diferencaPis = 0;
      analiseItem.valorPisCorreto = 0;
      analiseItem.aliqPisCorreto = 0;
      //this.logger.debug(`Sem regra PIS`);
      return;
    }

    // Base PIS = Valor Total Nota - ICMS Correto
    const basePis =
      (item.valorTotal || 0) - (analiseItem.valorIcmsCorreto || 0);
    analiseItem.valorPisCorreto =
      basePis * (regraNacional.aliqPis / 100);

    // Diferença
    analiseItem.aliqPisCorreto = regraNacional.aliqPis;
    analiseItem.diferencaPis =
      (item.valorPis || 0) - Number(analiseItem.valorPisCorreto);

    //this.logger.debug(`PIS - Base: ${basePis}, Aliq: ${regraNacional.aliqPis}, Valor Correto: ${analiseItem.valorPisCorreto}, Diferença: ${analiseItem.diferencaPis}`);
  }

  /**
   * Calcula COFINS correto e diferença
   */
  private calcularCofins(
    item: NfeItens,
    analiseItem: AnaliseNotaItens,
    nota: NfeDados,
    regraNacional: RegrasTributosNacional,
  ): void {
    //this.logger.debug(`Calculando COFINS para item ${item.id} (CST: ${item.cstCofins})`);

    // COFINS é calculado apenas para CST saída 01 ou 02
    const cstValidos = ['01', '02'];
    if (!cstValidos.includes(item.cstCofins)) {
      analiseItem.diferencaCofins = 0;
      analiseItem.valorCofinsCorreto = 0;
      analiseItem.aliqCofinsCorreto = 0;
      //this.logger.debug(`CST ${item.cstCofins} não precisa cálculo COFINS`);
      return;
    }

    if (!regraNacional || !regraNacional.aliqCofins) {
      analiseItem.diferencaCofins = 0;
      analiseItem.valorCofinsCorreto = 0;
      analiseItem.aliqCofinsCorreto = 0;
      //this.logger.debug(`Sem regra COFINS`);
      return;
    }

    // Base COFINS = Valor Total Nota - ICMS Correto
    const baseCofins =
      (item.valorTotal || 0) - (analiseItem.valorIcmsCorreto || 0);
    analiseItem.valorCofinsCorreto =
      baseCofins * (regraNacional.aliqCofins / 100);

    // Diferença
    analiseItem.aliqCofinsCorreto = regraNacional.aliqCofins;
    analiseItem.diferencaCofins =
      (item.valorCofins || 0) - Number(analiseItem.valorCofinsCorreto);

    //this.logger.debug(`COFINS - Base: ${baseCofins}, Aliq: ${regraNacional.aliqCofins}, Valor Correto: ${analiseItem.valorCofinsCorreto}, Diferença: ${analiseItem.diferencaCofins}`);
  }

  /**
   * Calcula totais da nota após análise dos itens
   */
  private async calcTotaisNota(
    analiseNota: AnaliseNota,
    todosItens: NfeItens[],
  ): Promise<AnaliseNota> {
    const analiseItens = await this.analiseNotaItensRepository.find({
      where: { analiseNota: { id: analiseNota.id } },
    });
    //console.log('===>> analiseItens', analiseItens);

    analiseNota.totalDiferencaIcms = analiseItens.reduce(
      (sum, item) => sum + (Number(item.diferencaIcms) || 0),
      0,
    );
    analiseNota.totalDiferencaPis = analiseItens.reduce(
      (sum, item) => sum + (Number(item.diferencaPis) || 0),
      0,
    );
    analiseNota.totalDiferencaCofins = analiseItens.reduce(
      (sum, item) => sum + (Number(item.diferencaCofins) || 0),
      0,
    );
    analiseNota.totalDiferenca =
      analiseNota.totalDiferencaIcms +
      analiseNota.totalDiferencaPis +
      analiseNota.totalDiferencaCofins;

    analiseNota.quantidadeItensAnalisados = todosItens.filter(
      (item) => item.situacao === 'ANALISADO',
    ).length;

    if (analiseNota.totalDiferenca === 0) {
      analiseNota.status = 'CONFORME';
    } else if (analiseNota.totalDiferenca > 0) {
      analiseNota.status = 'NÃO_CONFORME';
    } else {
      analiseNota.status = 'PARCIAL';
    }

    return analiseNota;

  }

  /**
   * Carrega regras em cache para os códigos de barras fornecidos
   */
  private async loadRulesGtinInCache(codigosBarras: string[]): Promise<void> {
    if (codigosBarras.length === 0) {
      return;
    }

    // Filtrar códigos que já estão no cache
    const codigosACarregar = codigosBarras.filter(
      (codigo) => !this.rulesCache.has(codigo),
    );

    if (codigosACarregar.length === 0) {
      this.logger.debug(`Todos os ${codigosBarras.length} códigos de barras estão em cache`);
      return;
    }

    this.logger.debug(`Carregando ${codigosACarregar.length} novos códigos de barras em cache`);

    // Buscar produtos GTIN da base de dados
    const produtos = await this.produtosRegrasGtinRepository.find({
      where:{
        codigoBarras: In(codigosACarregar),
      },
      relations: {
        regrasTributosNacionais: true,
        regrasTributosEstaduais: true,
      },
    });

    const codigosEncontrados = new Set(produtos.map((p) => p.codigoBarras));
    const codigosNaoEncontrados = codigosACarregar.filter(
      (codigo) => !codigosEncontrados.has(codigo),
    );

    // Adicionar produtos encontrados ao cache
    for (const produto of produtos) {
      this.rulesCache.set(produto.codigoBarras, produto);
    }

    // TODO: Buscar na API os códigos não encontrados e adicionar ao cache
    if (codigosNaoEncontrados.length > 0) {
      // this.logger.warn(
      //   `${codigosNaoEncontrados.length} códigos de barras não encontrados na base: ${codigosNaoEncontrados.join(', ')}`,
      // );
      
      try {
        // Buscar na API os GTINs não encontrados
        //this.logger.debug(`Consultando ${codigosNaoEncontrados.length} GTINs na API`);
        const resultadoApi = await this.regrasService.importGtinsFromBatch(codigosNaoEncontrados);

        // Processar produtos retornados da API
        if (resultadoApi.products && resultadoApi.products.length > 0) {
          //this.logger.log(`${resultadoApi.products.length} GTINs encontrados na API`);

          // ✅ Buscar TODOS os produtos salvos em uma única query
          const codigosApiRetornados = resultadoApi.products.map(p => p.codigoBarras);
          const produtosSalvos = await this.produtosRegrasGtinRepository.find({
            where: { codigoBarras: In(codigosApiRetornados) },
            relations: {
              regrasTributosNacionais: true,
              regrasTributosEstaduais: true,
            },
          });

          // Adicionar todos ao cache
          for (const produtoSalvo of produtosSalvos) {
            this.rulesCache.set(produtoSalvo.codigoBarras, produtoSalvo);
            this.logger.debug(
              `Produto GTIN ${produtoSalvo.codigoBarras} (NCM: ${produtoSalvo.ncm}) da API carregado em cache`,
            );
          }
        }

        // Log dos GTINs não encontrados nem na base nem na API
        if (resultadoApi.notFound && resultadoApi.notFound.length > 0) {
          this.logger.warn(
            `${resultadoApi.notFound.length} GTINs não encontrados na API: ${resultadoApi.notFound.join(', ')}`,
          );
        }
      } catch (error) {
        this.logger.error(
          `Erro ao consultar GTINs na API: ${error.message}. Prosseguindo com análise usando dados da base.`,
        );
      }
    }
  }
}
