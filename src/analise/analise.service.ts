import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { promises as fs } from 'fs';
import { join } from 'path';
import { ProdutosRegrasNcm } from '../regras/entities/produtos-tributaveis-regras-ncm.entity';
import { RegrasTributosEstadual } from '../regras/entities/regras-tributos-estaduais.entity';
import { RegrasTributosNacional } from '../regras/entities/regras-tributos-nacional.entity';
import { AnaliseNota } from './entities/analise-nota.entity';
import { AnaliseNotaItens } from './entities/analise-nota-itens.entity';
import regrasUfOrigDest from './entities/regras-uf-orig-dest.json';
import { NfeDados } from 'src/empresa/entities/nfe-dados.entity';
import { NfeItens } from 'src/empresa/entities/nfe-itens.entity';
import { ProdutosRegrasGtin } from '../regras/entities/gtin-produtos-tributaveis-regras-ncm.entity';
import { RegrasService } from '../regras/regras.service';

@Injectable()
export class AnaliseService {
  private readonly logger = new Logger(AnaliseService.name);
  private rulesCache: Map<string, ProdutosRegrasGtin> = new Map();
  private ncmRulesCache: Map<string, ProdutosRegrasNcm> = new Map();
  private logFilePath: string;
  private currentProcessId: string;
  private readonly logsDir = join(process.cwd(), 'logs');

  constructor(
    @InjectRepository(NfeDados)
    private nfeDadosRepository: Repository<NfeDados>,
    @InjectRepository(NfeItens)
    private nfeItensRepository: Repository<NfeItens>,
    @InjectRepository(ProdutosRegrasNcm)
    private produtosRegrasRepository: Repository<ProdutosRegrasNcm>,
    @InjectRepository(AnaliseNota)
    private analiseNotaRepository: Repository<AnaliseNota>,
    @InjectRepository(AnaliseNotaItens)
    private analiseNotaItensRepository: Repository<AnaliseNotaItens>,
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
      // Gerar ID único para este processamento
      this.currentProcessId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      this.logFilePath = join(this.logsDir, `processamento_${this.currentProcessId}.txt`);
      let msgInicio = `===== PROCESSAMENTO INICIADO ${this.currentProcessId} (${new Date().toISOString()})=====`;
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
      msgInicio += `\nTotal de notas pendentes: ${notas.length}`;

      this.logger.log(msgInicio);
      this.logProcessamento(msgInicio);

      // Buscar ou criar registro de análise

      const analisesTodasNotas = [];
      for (const nota of notas) {
        let analiseNota = {
          chaveAcesso: nota.chaveAcesso,
          nfeDados: nota,
          ufOrigem: nota.ufOrigem,
          ufDestino: nota.ufDestino,
          valorTotalNota: nota.valorTotal,
          quantidadeItensAnalisados: 0,
          status: 'PENDENTE',
        };
        analisesTodasNotas.push(analiseNota);
      }
      const analisesCriadas = await this.analiseNotaRepository.save(analisesTodasNotas);
      //this.logger.debug(`AnaliseNota criada com ID: ${analiseNota.id} para chave ${nota.chaveAcesso}`);


      // Processar itens pendentes
      const itensPendentes = notas.flatMap(nota => nota.itens.filter(item => item.situacao === 'PENDENTE'));

      // ✅ OTIMIZAÇÃO 1: Buscar TODOS os itens existentes em uma única query
      const itensExistentes = await this.analiseNotaItensRepository.find({
        where: { analiseNota: { id: In(analisesCriadas.map(a => a.id)) } },
        select: ['nfeItemId'],
      });
      const idsExistenteSet = new Set(itensExistentes.map(i => i.nfeItemId));

      // Preparar códigos de barras únicos
      const todosCodigosBarras = [...new Set(
        itensPendentes.filter(item => !idsExistenteSet.has(item.id) && /^\d+$/.test(item.codigoBarras)).map(item => item.codigoBarras)
      )];
      await this.loadRulesGtinInCache(todosCodigosBarras);

      // Preparar NCMs únicos e carregar todas as regras em cache
      const todosNcms = [...new Set(
        itensPendentes.filter(item => !idsExistenteSet.has(item.id) && /^\d+$/.test(item.ncm)).map(item => item.ncm)
      )];
      await this.loadRulesNcmInCache(todosNcms);
      

      return;

      let processadas = 0;
      let erros = 0;

      for (const nota of notas) {
        try {
          await this.analisarNota(nota, analisesCriadas.find(a => a.chaveAcesso === nota.chaveAcesso));
          processadas++;
        } catch (error) {
          this.logger.error(
            `Erro ao analisar nota ${nota.chaveAcesso}: ${error.message}`,
          );
          erros++;
        }
      }

      const msgFinal = `===== PROCESSAMENTO FINALIZADO ${this.currentProcessId} (${new Date().toISOString()}) | ${processadas} processadas, ${erros} erros =====`;
      this.logger.log(msgFinal);
      this.logProcessamento(msgFinal);

      return {
        totalNotas: notas.length,
        processadas,
        erros,
      };
    } catch (error) {
      const msgErro = `===== ERRO NO PROCESSAMENTO ${this.currentProcessId}: ${error.message} =====`;
      this.logger.error(msgErro);
      this.logProcessamento(msgErro);
      throw error;
    }
  }

  /**
   * Analisa uma nota individual
   */
  private async analisarNota(
    nota: NfeDados,
    analiseNota: AnaliseNota,
  ): Promise<void> {
    const iniProcessamento = Date.now();
    const itensAnaliseToSave: AnaliseNotaItens[] = [];
    const itensAtualizarSituacao: NfeItens[] = [];
    const itensParaAnaliseManuaual: NfeItens[] = [];

    // Processar GTINs
    for (const item of nota.itens) {
      const analiseItem = await this.analisarItemGtin(item, nota, analiseNota);
      if (analiseItem) {
        itensAnaliseToSave.push(analiseItem);
        itensAtualizarSituacao.push(item);
      }else{        
        // Processar NCMs
        const analiseItemNcm = await this.analisarItemNcm(item, nota, analiseNota);
        if (analiseItemNcm) {
          itensAnaliseToSave.push(analiseItemNcm);
          itensAtualizarSituacao.push(item);
        }else{
          itensParaAnaliseManuaual.push(item);
        }
      }
    }

   
    // ✅ OTIMIZAÇÃO 2: Batch update para itens com análise manual
    if (itensParaAnaliseManuaual.length > 0) {
      // fire-and-forget
      this.salvarItensAtualizados(itensParaAnaliseManuaual, 'ANALISE_MANUAL').catch(err =>
        this.logProcessamento(`Erro ao salvar itens para análise manual da nota ${nota.chaveAcesso}: ${err.message}`)
      );
    }

    // Salvar análises
    const itensSalvos = await this.salvarAnaliseItem(analiseNota, itensAnaliseToSave);

    // ✅ OTIMIZAÇÃO 2: Batch update para itens analisados
    if (itensAtualizarSituacao.length > 0) {
      // fire-and-forget
      this.salvarItensAtualizados(itensAtualizarSituacao, 'ANALISADO').catch(err =>
        this.logProcessamento(`Erro ao salvar itens para análise manual da nota ${nota.chaveAcesso}: ${err.message}`)
      );
    }

    // Verificar se todos os itens foram processados
    const todosItens = nota.itens;
    const todosProcessados = todosItens.every(
      (item) => item.situacao === 'ANALISADO' || item.situacao === 'IGNORADO' || item.situacao === 'ANALISE_MANUAL',
    );

    // Calcular totais da nota
    analiseNota = this.calcTotaisNota(analiseNota, todosItens, itensAnaliseToSave);
    // fire-and-forget 
    this.analiseNotaRepository.save(analiseNota).catch(err =>
      this.logProcessamento(`Erro ao salvar análise da nota ${nota.chaveAcesso}: ${err.message}`)
    );
    

    // Marcar nota como processada (fire-and-forget)
    if (todosProcessados) {
      nota.processada = true;
      nota.processadaAt = new Date();
      this.nfeDadosRepository.save(nota).catch(err =>
        this.logProcessamento(`Erro ao salvar nota ${nota.chaveAcesso}: ${err.message}`)
      );
    }

    const tempoProcessamento = Date.now() - iniProcessamento;
    const logMsg = `✓ Nota ${nota.chaveAcesso} | Status: ${analiseNota.status} | Itens: ${itensSalvos.length}/${todosItens.length} | Tempo: ${tempoProcessamento}ms | Diferença Total: R$ ${analiseNota.totalDiferenca?.toFixed(2) || 0}`;
    //this.logger.log(logMsg);
    this.logProcessamento(logMsg);
  }

  private async analisarItemGtin(item: NfeItens, nota: NfeDados, analiseNota: AnaliseNota): Promise<AnaliseNotaItens | null> {
    // Buscar ou criar análise do item
    let analiseItem ;
    // = await this.analiseNotaItensRepository.findOne({
    //   where: { nfeItem: { id: item.id } },
    // });

    if (!analiseItem) {
      analiseItem = this.analiseNotaItensRepository.create({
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
    let analiseItem 
    // = await this.analiseNotaItensRepository.findOne({
    //   where: { nfeItem: { id: item.id } },
    // });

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

    // Buscar produto e regras do cache
    const produto = this.ncmRulesCache.get(item.ncm);

    // Se não encontrou o produto, manter como pendente
    if (!produto) {
      // TODO: Mudar para buscar na api
      // this.logger.warn(`NCM ${item.ncm} não encontrado no cache`);
      return null;
    }

    // Calcular regras
    analiseItem = await this.calcularRegras(analiseItem, item, nota, produto);

    // Retornar item de análise para ser salvo no final
    return analiseItem;
  }

  private async calcularRegras(analiseItem: AnaliseNotaItens, item: NfeItens, nota: NfeDados, produto: ProdutosRegrasNcm): Promise<AnaliseNotaItens> {
    // Buscar regra estadual correta (menor CST para múltiplas regras)
    const regra = this.selecionarRegraEstadualMenorCst(produto.regrasTributosEstaduais, 'TO');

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

    // Buscar regra nacional correta (maior CST de entrada para múltiplas regras)
    const regraNacional = this.selecionarRegraNacionalMaiorCstEnt(produto.regrasTributosNacionais);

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

    // this.logger.debug(`===> Análise do item ${item.id} (GTIN) concluída - Diferenças: ICMS=${analiseItem.diferencaIcms}, PIS=${analiseItem.diferencaPis}, COFINS=${analiseItem.diferencaCofins}`);

    if (Number(analiseItem.diferencaIcms) > -1 && Number(analiseItem.diferencaIcms) < 1) {
      // ajustar para zero diferenças mínimas
      analiseItem.diferencaIcms = 0;
      analiseItem.valorIcmsCorreto = analiseItem.valorIcmsPago;
      analiseItem.aliqIcmsCorreto = item.aliqIcms;
    }

    if (Number(analiseItem.diferencaCofins) + Number(analiseItem.diferencaPis) > -1 && Number(analiseItem.diferencaCofins) + Number(analiseItem.diferencaPis) < 1) {
      // ajustar para zero diferenças mínimas
      analiseItem.diferencaCofins = 0;
      analiseItem.diferencaPis = 0;
      analiseItem.valorCofinsCorreto = analiseItem.valorCofinsPago;
      analiseItem.valorPisCorreto = analiseItem.valorPisPago;
      analiseItem.aliqCofinsCorreto = item.aliqCofins;
      analiseItem.aliqPisCorreto = item.aliqPis;
    }

    // this.logger.debug(`Análise do item ${item.id} (GTIN) concluída - Diferenças: ICMS=${analiseItem.diferencaIcms}, PIS=${analiseItem.diferencaPis}, COFINS=${analiseItem.diferencaCofins}`);

    // Calcular total de diferenças
    analiseItem.totalDiferenca =
      (analiseItem.diferencaIcms || 0) +
      (analiseItem.diferencaPis || 0) +
      (analiseItem.diferencaCofins || 0);

    analiseItem.conformidade =
      analiseItem.totalDiferenca === 0;

    return analiseItem;
  }
  /**
   * ✅ OTIMIZAÇÃO 2: Atualiza situação de múltiplos itens em uma única operação
   */
  private async salvarItensAtualizados(itens: NfeItens[], situacao: string): Promise<void> {
    if (itens.length === 0) return;

    try {
      const idsParaAtualizar = itens.map(i => i.id);
      await this.nfeItensRepository
        .createQueryBuilder()
        .update(NfeItens)
        .set({ situacao })
        .whereInIds(idsParaAtualizar)
        .execute();
    } catch (error) {
      this.logger.error(`Erro ao atualizar itens (${situacao}): ${error.message}`);
      this.logProcessamento(`Erro ao atualizar itens (${situacao}): ${error.message}`);
    }
  }

  /**
   * Salva os itens de análise em uma única operação em massa
   */
  private async salvarAnaliseItem(
    analiseNota: AnaliseNota,
    analiseItens: AnaliseNotaItens[],
  ): Promise<AnaliseNotaItens[]> {
    try {
      // Atribuir analiseNota a todos os itens
      const itensComAnalise = analiseItens.map(item => ({
        ...item,
        analiseNota: analiseNota,
      }));

      // Salvar todos os itens em uma única operação
      const itensSalvos = await this.analiseNotaItensRepository.save(itensComAnalise);
      //this.logger.debug(`${itensSalvos.length} itens de análise salvos com sucesso em uma única operação`);
      return itensSalvos;
    } catch (error) {
      this.logger.error(`Erro ao salvar análises: ${error.message}`, error.stack);
      this.logProcessamento(`✗ Erro ao salvar itens de análise: ${error.message}`);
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
  private calcTotaisNota(
    analiseNota: AnaliseNota,
    todosItens: NfeItens[],
    itensAnalise: AnaliseNotaItens[],
  ): AnaliseNota {
    const analiseItens = itensAnalise;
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
   * Carrega regras em cache para os NCMs fornecidos (incluindo múltiplas regras)
   */
  private async loadRulesNcmInCache(ncms: string[]): Promise<void> {
    if (ncms.length === 0) {
      return;
    }

    // Filtrar NCMs que já estão no cache
    const ncmsACarregar = ncms.filter(
      (ncm) => !this.ncmRulesCache.has(ncm),
    );

    if (ncmsACarregar.length === 0) {
      //this.logger.debug(`Todos os ${ncms.length} NCMs estão em cache`);
      return;
    }

    //this.logger.debug(`Carregando ${ncmsACarregar.length} novos NCMs em cache`);

    // ✅ Buscar TODOS os produtos, incluindo com múltiplas regras
    const produtosValidos = await this.produtosRegrasRepository.find({
      where: {
        ncm: In(ncmsACarregar),
      },
      relations: {
        regrasTributosNacionais: true,
        regrasTributosEstaduais: true,
      },
    });

    // Adicionar todos os produtos ao cache (com regra única ou múltipla)
    for (const produto of produtosValidos) {
      this.ncmRulesCache.set(produto.ncm, produto);
    }

    const ncmsEncontrados = new Set(produtosValidos.map((p) => p.ncm));
    const ncmsNaoEncontrados = ncmsACarregar.filter(
      (ncm) => !ncmsEncontrados.has(ncm),
    );

    if (ncmsNaoEncontrados.length > 0) {
      // this.logger.warn(
      //   `${ncmsNaoEncontrados.length} NCMs não encontrados na base: ${ncmsNaoEncontrados.join(', ')}`,
      // );
    }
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
      //this.logger.debug(`Todos os ${codigosBarras.length} códigos de barras estão em cache`);
      return;
    }

    //this.logger.debug(`Carregando ${codigosACarregar.length} novos códigos de barras em cache`);

    // Buscar produtos GTIN da base de dados
    const produtos = await this.produtosRegrasGtinRepository.find({
      where: {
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
    
    if (codigosNaoEncontrados.length > 0) {      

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
            // this.logger.debug(
            //   `Produto GTIN ${produtoSalvo.codigoBarras} (NCM: ${produtoSalvo.ncm}) da API carregado em cache`,
            // );
          }
        }

        // Log dos GTINs não encontrados nem na base nem na API
        if (resultadoApi.notFound && resultadoApi.notFound.length > 0) {
          // this.logger.warn(
          //   `${resultadoApi.notFound.length} GTINs não encontrados na API: ${resultadoApi.notFound.join(', ')}`,
          // );
        }
      } catch (error) {
        this.logger.error(
          `Erro ao consultar GTINs na API: ${error.message}. Prosseguindo com análise usando dados da base.`,
        );
      }
    }
  }

  /**
   * Seleciona a regra estadual com o menor CST CSOSN (em caso de múltiplas regras)
   */
  private selecionarRegraEstadualMenorCst(
    regras: RegrasTributosEstadual[] | undefined,
    uf: string,
  ): RegrasTributosEstadual | undefined {
    if (!regras || regras.length === 0) {
      return undefined;
    }

    // Filtrar regras pelo UF
    const regrasPorUf = regras.filter((r) => r.uf === uf);
    if (regrasPorUf.length === 0) {
      return undefined;
    }

    // Se houver apenas uma regra, retornar
    if (regrasPorUf.length === 1) {
      return regrasPorUf[0];
    }

    // Selecionar a regra com o menor CSOSN
    return regrasPorUf.reduce((menorRegra, regraAtual) => {
      const cstMenor = Number(menorRegra.cstCsosn || 999);
      const cstAtual = Number(regraAtual.cstCsosn || 999);
      return cstAtual < cstMenor ? regraAtual : menorRegra;
    });
  }

  /**
   * Seleciona a regra nacional com o maior CST de entrada (cstcstEnt) em caso de múltiplas regras
   */
  private selecionarRegraNacionalMaiorCstEnt(
    regras: RegrasTributosNacional[] | undefined,
  ): RegrasTributosNacional | undefined {
    if (!regras || regras.length === 0) {
      return undefined;
    }

    // Se houver apenas uma regra, retornar
    if (regras.length === 1) {
      return regras[0];
    }

    // Selecionar a regra com o maior CST de entrada (cstcstEnt)
    return regras.reduce((maiorRegra, regraAtual) => {
      const cstMaior = Number(maiorRegra.cstcstEnt || 0);
      const cstAtual = Number(regraAtual.cstcstEnt || 0);
      return cstAtual > cstMaior ? regraAtual : maiorRegra;
    });
  }

  /**
   * Log assíncrono em arquivo (fire-and-forget)
   */
  private logProcessamento(mensagem: string): void {
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${mensagem}\n`;

    // Fire-and-forget: não aguarda a escrita
    fs.appendFile(this.logFilePath, logLine).catch((err) => {
      this.logger.error(`Erro ao escrever log: ${err.message}`);
    });
  }
}
