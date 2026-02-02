import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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

@Injectable()
export class AnaliseService {
  private readonly logger = new Logger(AnaliseService.name);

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
    @InjectRepository(Empresas)
    private empresasRepository: Repository<Empresas>,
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
    for (const item of itensPendentes) {
      await this.analisarItemNcm(item, nota, analiseNota);
    }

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

  /**
   * Analisa um item individual da nota
   */
  private async analisarItemNcm(
    item: NfeItens,
    nota: NfeDados,
    analiseNota: AnaliseNota,
  ): Promise<void> {
    // Buscar ou criar análise do item
    let analiseItem = await this.analiseNotaItensRepository.findOne({
      where: { nfeItem: { id: item.id } },
    });

    if (!analiseItem) {
      analiseItem = await this.analiseNotaItensRepository.save({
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

    // Inicializar campos de cálculo
    analiseItem.valorIcmsCorreto = analiseItem.valorIcmsCorreto || 0;
    analiseItem.aliqIcmsCorreto = analiseItem.aliqIcmsCorreto || 0;
    analiseItem.redBcIcmsCorreto = analiseItem.redBcIcmsCorreto || 0;
    analiseItem.diferencaIcms = analiseItem.diferencaIcms || 0;
    analiseItem.valorPisCorreto = analiseItem.valorPisCorreto || 0;
    analiseItem.aliqPisCorreto = analiseItem.aliqPisCorreto || 0;
    analiseItem.diferencaPis = analiseItem.diferencaPis || 0;
    analiseItem.valorCofinsCorreto = analiseItem.valorCofinsCorreto || 0;
    analiseItem.aliqCofinsCorreto = analiseItem.aliqCofinsCorreto || 0;
    analiseItem.diferencaCofins = analiseItem.diferencaCofins || 0;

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
      return;
    }


    // Verificar se tem mais de 1 regra estadual ou federal
    if (
      produto.quantidadeRegrasFederais > 1 ||
      produto.quantidadeRegrasEstaduais > 1
    ) {
      item.situacao = 'ANALISE_MANUAL';
      await this.nfeItensRepository.save(item);
      this.logger.log(
        `Item do NCM ${item.ncm} marcado para análise manual (múltiplas regras)`,
      );
      return;
    }
    // Buscar regra da UF da empresa
    // TODO: Mudar para regra de UF de origem/destino com fallback na api
    const regra = await this.regrasTributosEstadualRepository.findOne({
      where: {
        produto: { id: produto.id },
        uf: 'TO', // Usar UF de destino como fallback
      },
    });
    //this.logger.debug(`Regra estadual para produto ${produto.ncm} na UF TO:`, regra);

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
    this.logger.debug(`Análise do item ${item.id} concluída - Diferenças: ICMS=${analiseItem.diferencaIcms}, PIS=${analiseItem.diferencaPis}, COFINS=${analiseItem.diferencaCofins}`);

    // Calcular total de diferenças
    analiseItem.totalDiferenca =
      (analiseItem.diferencaIcms || 0) +
      (analiseItem.diferencaPis || 0) +
      (analiseItem.diferencaCofins || 0);

    analiseItem.conformidade =
      analiseItem.totalDiferenca === 0;

    item.situacao = 'ANALISADO';
    await this.nfeItensRepository.save(item);

    // Salvar análise de forma síncrona com await
    await this.salvarAnaliseItem(analiseNota, analiseItem);
  }

  /**
   * Salva a análise do item de forma síncrona
   */
  private async salvarAnaliseItem(
    analiseNota: AnaliseNota,
    analiseItem: AnaliseNotaItens,
  ): Promise<void> {
    try {
      //this.logger.debug(`Iniciando salvamento do item de análise - Diferenças: ICMS=${analiseItem.diferencaIcms}, PIS=${analiseItem.diferencaPis}, COFINS=${analiseItem.diferencaCofins}, Total=${analiseItem.totalDiferenca}`);

      // Garantir que analiseNota foi salva e tem ID
      if (!analiseNota.id) {
        const saved = await this.analiseNotaRepository.save(analiseNota);
        analiseItem.analiseNota = saved;
        //this.logger.debug(`AnaliseNota foi salva com ID: ${saved.id}`);
      } else {
        analiseItem.analiseNota = analiseNota;
      }

      // Salvar item de análise
      const itemSalvo = await this.analiseNotaItensRepository.save(analiseItem);
      //this.logger.debug(`Análise do item ${itemSalvo.id} salva com sucesso - Total Diferença: ${itemSalvo.totalDiferenca}`);
    } catch (error) {
      this.logger.error(`Erro ao salvar análise: ${error.message}`, error.stack);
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
      } else if (padraoUf) {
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
}
