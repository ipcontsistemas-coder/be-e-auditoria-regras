import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import csvParser from 'csv-parser';
import { RegrasTributosNacional } from './entities/regras-tributos-nacional.entity';
import { RegrasTributosEstadual } from './entities/regras-tributos-estaduais.entity';
import { ProdutosRegrasNcm } from './entities/produtos-tributaveis-regras-ncm.entity';
import { ProdutosRegrasGtin } from './entities/gtin-produtos-tributaveis-regras-ncm.entity';
import { GtinRegrasTributosNacional } from './entities/gtin-regras-tributos-nacional.entity';
import { GtinRegrasTributosEstadual } from './entities/gtin-regras-tributos-estaduais.entity';

interface NCMRecord {
  ncm: string;
  ex?: string;
  descricao?: string;
}

interface ConsultNCMRequest {
  clientBehavior: string;
  partnerBehavior: string;
  clientStatus: string;
  clientCnpjCpf: string;
  userID: string;
  managerId: number;
  managerEmail: string;
  method: string;
  requestSource: string;
  userLogged: string;
  email: string;
  company: string;
  emailExport: string;
  token: string;
  uf: string;
  taxRegimeType: number;
  taxRegime: number;
  activity: string;
  validity: string;
  nCms: Array<{ code: string; ex: string }>;
  specialRegime: string;
}

interface CBS {
  cClassTrib: string;
  descrcClassTrib: string;
  cst: string;
  descrCST: string;
  aliquota: number;
  reducao: number;
  reducaoBcCBS: number;
  anexo: string;
  ampLegal: string;
  dtVigIni: string;
  dtVigFin: string;
}

interface IS {
  cClassTrib?: string;
  descrcClassTrib?: string;
  cst?: string;
  descrCST?: string;
  aliquota?: number;
  reducao?: number;
  reducaoBcIS?: number;
  anexo?: string;
  ampLegal?: string;
  dtVigIni?: string;
  dtVigFin?: string;
}

interface FederalData {
  codigo: number;
  cestCodigo: string;
  descricao: string;
  ncmDescricao: string;
  cestDescricao: string;
  cstPisCofinsEntrada: string;
  cstPisCofinsSaida: string;
  aliqPis: number;
  aliqCofins: number;
  natRecIsenta: string;
  cstIpiEntrada: string;
  cstIpiSaida: string;
  aliqIpi: number;
  exIpi: string;
  tipiDescription: string;
  codEnqIpi: string;
  medicamento: string;
  usoVeterinario: string;
  medicamentoTipo: string;
  medicamentoLista: string;
  anpCodigo: string;
  amparoLegal: string;
  dtVigIni: string;
  dtVigFin: string;
  cbs: CBS;
  is: IS | null;
}

interface IBS {
  cClassTrib: string;
  descrcClassTrib: string;
  cst: string;
  descrCST: string;
  ibsUF: number;
  ibsMun: number;
  reducaoaliqIBS: number;
  reducaoBcIBS: number;
  anexo: string;
  ampLegal: string;
  dtVigIni: string;
  dtVigFin: string;
}

interface PDV {
  aliqIcmsPdv: number;
  simbPdv: string;
  cstCsosn: string;
  aliqIcmsInterna: number;
  cstEnt: string;
  cstSai: string;
  aliqPis: number;
  aliqCofins: number;
}

interface AmparoLegal {
  description: string;
  type: string;
}

interface StateData {
  codigo: number;
  codExcecao: number;
  isento: string;
  aliquota: number;
  aliqIcmsSt: number;
  aliquotaPDV: number;
  aliquotaEfetiva: number;
  iva: number;
  reducaoBC: number;
  aliqFCP: number;
  estd_antecipado: string;
  reducaoBcSt: number;
  aliqIcmsCredito: number;
  percDiferimento: number;
  percIsencao: number;
  desonerado: null;
  codigoBenef: string;
  cstIcms: string;
  cfop: string;
  dtVigIni: string;
  dtVigFin: string;
  ibs: IBS;
  amparoLegal: AmparoLegal[];
  pdv: PDV;
  uf?: string;
}

interface NCMData {
  ncmCode: string;
  activity: string;
  validity: string;
  federal: FederalData;
  state: StateData;
  ncmDescricao?: string;
}

interface NCMNotFound {
  code: string;
  ex: string;
}

interface ImportResults {
  totalProcessed: number;
  successCount: number;
  errorCount: number;
  errors: Array<{ ncm: string; error: string }>;
  savedProducts: ProdutosRegrasNcm[];
  savedNationalRules: RegrasTributosNacional[];
  savedStateRules: RegrasTributosEstadual[];
  batchesProcessed: number;
}

interface ConsultNCMResponse {
  totalSend: number;
  totalRet: number;
  ncMs: NCMData[];
  ncMsNotFound: NCMNotFound[];
}

// ===== Interfaces para consulta GTIN =====

interface GtinRecord {
  codigoBarras: string;
}

interface PisCofinsData {
  ncm: string;
  cest: string;
  cestDescription: string;
  cstEnt: string;
  cstSai: string;
  aliqPis: number;
  aliqCofins: number;
  natRec: string;
  natRecDescription: string;
  codAnp: string;
  amparoLegal: string | null;
  pmc: string;
}

interface IpiData {
  cstEnt: string;
  cstSai: string;
  aliqIpi: number;
  codEnq: string;
  ex: string;
  descriTipi: string;
}

interface IcmsData {
  codRegra: number;
  codExcecao: number;
  uf: string;
  cstCsosn: string;
  aliqIcms: number;
  aliqIcmsCredito: number;
  redBcIcms: number;
  redBcIcmsSt: number;
  aliqIcmsSt: number;
  iva: number;
  fcp: number;
  codBenef: string;
  percDifer: number;
  isento: string;
  pIsencao: number;
  antecipado: string;
  desonerado: string;
  aliqDesonerado: number;
  excecao: number;
  cfop: string;
  lawGrounds: AmparoLegal[];
  dtVigIni: string;
  dtVigFin: string;
}

interface IbsData {
  cClassTrib: string;
  descrcClassTrib: string;
  cst: string;
  descrCST: string;
  ibsUF: number;
  ibsMun: number;
  reducaoaliqIBS: number;
  reducaoBcIBS: number;
  anexo: string;
  ampLegal: string;
  dtVigIni: string;
  dtVigFin: string;
}

interface CbsData {
  cClassTrib: string;
  descrcClassTrib: string;
  cst: string;
  descrCST: string;
  aliquota: number;
  reducao: number;
  reducaoBcCBS: number;
  anexo: string;
  ampLegal: string;
  dtVigIni: string;
  dtVigFin: string;
}

interface GtinProductData {
  caracTrib: string;
  atividade: string;
  codImendes: string;
  codBarras: string;
  descricao: string;
  dtVigIni: string;
  dtVigFin: string;
  dtVigencia: string;
  pisCofins: PisCofinsData;
  ipi: IpiData;
  icms: IcmsData;
  ibs: IbsData;
  cbs: CbsData;
  is: any | null;
  pdv: PDV;
  codGroup: string;
}

interface ConsultGtinResponse {
  products: GtinProductData[];
  productsNotFound: string[];
}

// ===== Interfaces para retorno de produtos GTIN parseados =====

interface ParsedGtinProduct {
  codigoBarras: string;
  descricao: string;
  ncm: string;
  pisCofins: PisCofinsData;
  icms: IcmsData;
  ibs?: IbsData;
  cbs?: CbsData;
  pdv?: PDV;
}

interface GtinImportResult {
  products: ParsedGtinProduct[];
  notFound: string[];
  errorCount: number;
}

@Injectable()
export class RegrasService {
  private readonly logger = new Logger(RegrasService.name);
  private readonly API_URL_NCM = 'https://consultatributos.e-auditoria.com.br:8443/portal_imendes/v1/public/ConsultNCM';
  private readonly API_URL_GTIN = 'https://consultatributos.e-auditoria.com.br:8443/portal_imendes/v1/public/Consult';

  constructor(
    @InjectRepository(RegrasTributosNacional)
    private regrasTributosNacionalRepository: Repository<RegrasTributosNacional>,
    @InjectRepository(RegrasTributosEstadual)
    private regrasTributosEstadualRepository: Repository<RegrasTributosEstadual>,
    @InjectRepository(ProdutosRegrasNcm)
    private produtosRegrasRepository: Repository<ProdutosRegrasNcm>,
    @InjectRepository(ProdutosRegrasGtin)
    private produtosRegrasGtinRepository: Repository<ProdutosRegrasGtin>,
    @InjectRepository(GtinRegrasTributosNacional)
    private gtinRegrasTributosNacionalRepository: Repository<GtinRegrasTributosNacional>,
    @InjectRepository(GtinRegrasTributosEstadual)
    private gtinRegrasTributosEstadualRepository: Repository<GtinRegrasTributosEstadual>,
    private configService: ConfigService,
  ) {}

  /**
   * Consulta todas as regras de um NCM específico
   */
  async consultarRegrasNCM(ncm: string): Promise<ProdutosRegrasNcm | null> {
    try {
      // Remove caracteres não numéricos do NCM para padronizar a busca
      const ncmCode = ncm.replace(/\D/g, '');

      //this.logger.log(`Buscando regras para NCM: ${ncmCode}`);

      const product = await this.produtosRegrasRepository.findOne({
        where: { ncm: ncmCode },
        relations: ['regrasTributosNacionais', 'regrasTributosEstaduais'],
      });

      if (!product) {
        this.logger.warn(`NCM ${ncmCode} não encontrado`);
        return null;
      }

      //this.logger.log(
    //     `NCM ${ncmCode} encontrado com ${product.quantidadeRegrasFederais} regras federais e ${product.quantidadeRegrasEstaduais} regras estaduais`
    //   );

      return product;
    } catch (error) {
      this.logger.error(`Erro ao consultar regras do NCM ${ncm}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Importa NCMs do TXT, faz requisição na API em lotes e salva as respostas
   */
  async importNCMsFromCSV(filePath?: string): Promise<ImportResults> {
    try {
      const resolvedPath = filePath || path.join(process.cwd(), 'src/regras/NCM.txt');

      if (!fs.existsSync(resolvedPath)) {
        throw new Error(`Arquivo não encontrado: ${resolvedPath}`);
      }

      const ncmRecordsRaw: NCMRecord[] = await this.parseNCMFile(resolvedPath);
      // remove duplicados
      const ncmRecords = ncmRecordsRaw.filter((record, index, self) =>
        index === self.findIndex((r) => r.ncm === record.ncm)
      );

      //this.logger.log(`Lidos ${ncmRecords.length} registros do CSV`);

      const results: ImportResults = {
        totalProcessed: 0,
        successCount: 0,
        errorCount: 0,
        errors: [],
        savedProducts: [],
        savedNationalRules: [],
        savedStateRules: [],
        batchesProcessed: 0,
      };

      // Dividir NCMs em lotes de até mil registros
      const BATCH_SIZE = 1000;
      const ncmBatches = this.chunkArray(ncmRecords, BATCH_SIZE);
      //this.logger.log(`Total de lotes: ${ncmBatches.length}`);

      for (let batchIndex = 0; batchIndex < ncmBatches.length; batchIndex++) {
        const batch = ncmBatches[batchIndex];
        //this.logger.log(`Processando lote ${batchIndex + 1}/${ncmBatches.length} com ${batch.length} NCMs`);

        try {
          const response = await this.consultNCMBatch(batch);
          console.log(`Encontrados (${new Date().toISOString()}):`, response.ncMs.length);
          if (response && response.ncMs && response.ncMs.length > 0) {
            // Agrupar por NCM code para processar múltiplas regras por NCM
            const ncmCodeMap = new Map<string, NCMData[]>();
            for (const ncmData of response.ncMs) {
              if (!ncmCodeMap.has(ncmData.ncmCode)) {
                ncmCodeMap.set(ncmData.ncmCode, []);
              }
              ncmCodeMap.get(ncmData.ncmCode)!.push(ncmData);
            }

            // Processar todos os NCMs em paralelo
            const savePromises: Promise<void>[] = [];
            for (const [ncmCode, ncmDataList] of ncmCodeMap.entries()) {
              const originalRecord = batch.find(r => r.ncm.replace(/\D/g, '') === ncmCode);
              
              if (!originalRecord) continue;

              // Salvar todas as regras do NCM (podem ser múltiplas)
              const multiResponse: ConsultNCMResponse = {
                totalSend: 1,
                totalRet: ncmDataList.length,
                ncMs: ncmDataList,
                ncMsNotFound: [],
              };
              savePromises.push(this.saveResponse(originalRecord, multiResponse, results));
            }

            // Aguardar todas as operações de save em paralelo
            if (savePromises.length > 0) {
              await Promise.all(savePromises);
            }
          }

          results.batchesProcessed++;
          results.totalProcessed += batch.length;
          //this.logger.log(`Lote ${batchIndex + 1} processado com sucesso`);
        } catch (error) {
          results.errorCount += batch.length;
          batch.forEach((record) => {
            results.errors.push({
              ncm: record.ncm,
              error: error.message,
            });
          });
          this.logger.error(`Erro ao processar lote ${batchIndex + 1}: ${error.message}`);
          console.log(error)
        }
      }

      //this.logger.log(`Importação finalizada: ${results.totalProcessed} processados, ${results.successCount} sucesso, ${results.errorCount} erros, ${results.batchesProcessed} lotes`);
      return results;
    } catch (error) {
      this.logger.error(`Erro na importação: ${error.message}`);
      throw error;
    }
  }

  /**
   * Divide um array em chunks (lotes)
   */
  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  /**
   * Faz requisição POST para a API de consultNCM com um lote de NCMs
   */
  private async consultNCMBatch(ncmRecords: NCMRecord[]): Promise<ConsultNCMResponse> {
    const requestBody = this.buildRequestBodyBatch(ncmRecords);

    const bodyString = JSON.stringify(requestBody);
    const contentLength = Buffer.byteLength(bodyString, 'utf8');

    const headers = {
      'tokensession': this.configService.get('REGRAS_TOKEN_SESSION'),
      'email': 'usuario',
      'userId': Number(this.configService.get('REGRAS_USER_ID')),
      'Content-Type': 'application/json',
      'Content-Length': contentLength,
      'Host': 'consultatributos.e-auditoria.com.br:8443',
    };

    //this.logger.log(`Consultando ${ncmRecords.length} NCMs na API`);

    const httpsAgent = new https.Agent({
      rejectUnauthorized: false,
    });

    const response = await axios.post<ConsultNCMResponse>(this.API_URL_NCM, requestBody, {
      headers,
      httpAgent: undefined,
      httpsAgent,
      timeout: 5 * 60 * 1000, // 5 minutos
    });

    return response.data;
  }

  /**
   * Importa GTINs, faz requisição na API em lotes e retorna os dados parseados imediatamente
   * Salva no banco de forma assíncrona em background
   */
  async importGtinsFromBatch(codigosBarras: string[]): Promise<GtinImportResult> {
    try {
      // Remove duplicados
      const codigosUnicos = [...new Set(codigosBarras)];

      if (codigosUnicos.length === 0) {
        throw new Error('Nenhum código de barras fornecido');
      }

      this.logger.log(`Iniciando busca de ${codigosUnicos.length} GTINs na API`);

      const resultado: GtinImportResult = {
        products: [],
        notFound: [],
        errorCount: 0,
      };

      // Dividir GTINs em lotes de até 1000 registros
      const BATCH_SIZE = 1000;
      const gtinBatches = this.chunkArray(
        codigosUnicos.map(codigo => ({ codigoBarras: codigo })),
        BATCH_SIZE
      );

      // this.logger.log(`Total de lotes: ${gtinBatches.length}`);

      for (let batchIndex = 0; batchIndex < gtinBatches.length; batchIndex++) {
        const batch = gtinBatches[batchIndex];

        try {
          // this.logger.log(`Consultando lote ${batchIndex + 1}/${gtinBatches.length} com ${batch.length} GTINs`);
          
          const response = await this.consultarRegrasGtinBatch(batch);

          if (response && response.products && response.products.length > 0) {
            // Processar e parsear todos os produtos
            for (const productData of response.products) {
              try {
                const parsedProduct: ParsedGtinProduct = {
                  codigoBarras: productData.codBarras,
                  descricao: productData.descricao,
                  ncm: productData.pisCofins.ncm,
                  pisCofins: productData.pisCofins,
                  icms: productData.icms,
                  ibs: productData.ibs,
                  cbs: productData.cbs,
                  pdv: productData.pdv,
                };
                
                resultado.products.push(parsedProduct);

                // Salvar no banco de forma assíncrona (não aguardar)
                this.saveGtinResponseAsync(productData).catch((error) => {
                  this.logger.error(`Erro ao salvar GTIN ${productData.codBarras} em background: ${error.message}`);
                });
              } catch (error) {
                resultado.errorCount++;
                this.logger.error(`Erro ao parsear GTIN ${productData.codBarras}: ${error.message}`);
              }
            }

            // Registrar GTINs não encontrados
            if (response.productsNotFound && response.productsNotFound.length > 0) {
              resultado.notFound.push(...response.productsNotFound);
              resultado.errorCount += response.productsNotFound.length;
              //this.logger.warn(`${response.productsNotFound.length} GTINs não encontrados na API`);
            }
          }

          //this.logger.log(`Lote ${batchIndex + 1} recuperado com sucesso`);
        } catch (error) {
          resultado.errorCount += batch.length;
          batch.forEach((record) => {
            resultado.notFound.push(record.codigoBarras);
          });
          this.logger.error(`Erro ao consultar lote ${batchIndex + 1}: ${error.message}`);
        }
      }

      this.logger.log(
        `Busca de GTINs finalizada: ${resultado.products.length} encontrados, ${resultado.notFound.length} não encontrados, ${resultado.errorCount} erros`
      );
      return resultado;
    } catch (error) {
      this.logger.error(`Erro na busca de GTINs: ${error.message}`);
      throw error;
    }
  }

  /**
   * Consulta regras de GTINs em lote
   */
  private async consultarRegrasGtinBatch(gtinRecords: GtinRecord[]): Promise<ConsultGtinResponse> {
    const requestBody = this.buildRequestBodyBatchGtin(gtinRecords);

    const bodyString = JSON.stringify(requestBody);
    const contentLength = Buffer.byteLength(bodyString, 'utf8');

    const headers = {
      'tokensession': this.configService.get('REGRAS_TOKEN_SESSION'),
      'email': 'usuario',
      'userId': Number(this.configService.get('REGRAS_USER_ID')),
      'Content-Type': 'application/json',
      'Content-Length': contentLength,
      'Host': 'consultatributos.e-auditoria.com.br:8443',
    };

    //this.logger.log(`Consultando ${gtinRecords.length} GTINs na API`);

    const httpsAgent = new https.Agent({
      rejectUnauthorized: false,
    });

    const response = await axios.post<ConsultGtinResponse>(this.API_URL_GTIN, requestBody, {
      headers,
      httpAgent: undefined,
      httpsAgent,
      timeout: 5 * 60 * 1000, // 5 minutos
    });

    return response.data;
  }

  /**
   * Constrói o body da requisição com múltiplos NCMs
   */
  private buildRequestBodyBatch(ncmRecords: NCMRecord[]): any {
    const nCmsArray = ncmRecords
      .filter((record) => record.ncm)
      .map((record) => ({
        code: record.ncm.replace(/\D/g, ''),
        ex: '',
      }));
    const today = new Date();
    const firstDayOfTheMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    return {
        clientBehavior: '',
        partnerBehavior: '',
        clientStatus: 'N',
        clientCnpjCpf: this.configService.get('REGRAS_CLIENT_CNPJ_CPF'),
        userID: Number(this.configService.get('REGRAS_USER_ID')),
        managerId: 0,
        managerEmail: '',
        method: 'GTCONSULTA_INDIVIDUAL',
        requestSource: 'PORTAL',
        userLogged: 'true',
        email: 'admin@e-auditoria.com.br',
        company: 'IMENDES',
        emailExport: 'admin@e-auditoria.com.br',
        token: this.configService.get('REGRAS_TOKEN_REQUEST'),
        uf: 'TO',
        taxRegimeType: 1,
        taxRegime: 1,
        activity: 'VAREJO',
        validity: firstDayOfTheMonth.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }),
        nCms: nCmsArray,
        specialRegime: "",

    };
  }

  /**
   * Constrói o body da requisição com múltiplos GTINs
   */
  private buildRequestBodyBatchGtin(gtinRecords: GtinRecord[]): any {
    const productsArray = gtinRecords
      .filter((record) => record.codigoBarras)
      .map((record) => ({
        code: record.codigoBarras.replace(/\D/g, ''),
      }));
    const today = new Date();

    return {
      header: {
        clientBehavior: '',
        partnerBehavior: '',
        clientStatus: 'N',
        clientCnpjCpf: this.configService.get('REGRAS_CLIENT_CNPJ_CPF'),
        userID: Number(this.configService.get('REGRAS_USER_ID')),
        managerId: 0,
        managerEmail: '',
        method: 'GTCONSULTA_INDIVIDUAL',
        requestSource: 'PORTAL',
        userLogged: 'true',
        consultType: 1,
        batch: false,
        validity: today.toISOString().split('T')[0], // YYYY-MM-DD
        email: 'admin@e-auditoria.com.br',
        company: 'IMENDES',
        emailExport: 'admin@e-auditoria.com.br',
        token: this.configService.get('REGRAS_TOKEN_REQUEST'),
        uf: 'TO',
        taxRegimeType: 1,
        taxRegime: 0,
        activity: 'VAREJO',
      },
      products: productsArray,
    };
  }

  /**
   * Parseia o arquivo TXT com um NCM por linha
   */
  private parseNCMFile(filePath: string): Promise<NCMRecord[]> {
    return new Promise((resolve, reject) => {
      const records: NCMRecord[] = [];

      fs.readFile(filePath, 'utf-8', (err, data) => {
        if (err) {
          reject(err);
          return;
        }

        const lines = data.split('\n');
        lines.forEach((line) => {
          const ncm = line.trim();
          if (ncm && ncm.length > 0) {
            records.push({
              ncm,
              ex: '',
              descricao: '',
            });
          }
        });

        resolve(records);
      });
    });
  }

  /**
   * Salva a resposta da API nas entidades
   * Permite múltiplas regras por NCM (diferentes atividades, validades, etc)
   * Otimizado para batch inserts
   */
  private async saveResponse(record: NCMRecord, response: ConsultNCMResponse, results: ImportResults): Promise<void> {
    if (!response.ncMs || response.ncMs.length === 0) {
      return;
    }

    const ncmCode = record.ncm.replace(/\D/g, '');

    // Salvar produto (usa a descrição da primeira regra ou do registro)
    const firstNCMData = response.ncMs[0];
    let product = await this.saveProduto(ncmCode, firstNCMData.federal.tipiDescription || record.descricao);
    if (!product) {
      return;
    }

    if (response.ncMs.length > 1) {
      //this.logger.log(`NCM ${ncmCode} tem ${response.ncMs.length} regras de tributação - salvando todas`);
    }

    // Preparar arrays para batch insert
    const nacionalRulesEntities: any[] = [];
    const estadualRulesEntities: any[] = [];

    // Preparar todas as regras para inserção em lote
    for (const ncmData of response.ncMs) {
      // Preparar regras nacionais (federais)
      if (ncmData.federal) {
        const nationalRule = {
          produtoId: product.id,
          cstcstEnt: ncmData.federal.cstPisCofinsEntrada || '',
          cstSai: ncmData.federal.cstPisCofinsSaida || '',
          aliqPis: ncmData.federal.aliqPis || null,
          aliqCofins: ncmData.federal.aliqCofins || null,
          natRecIsenta: ncmData.federal.natRecIsenta || null,
          dtVigIni: ncmData.federal.dtVigIni ? this.parseDate(ncmData.federal.dtVigIni) : null,
          dtVigFin: ncmData.federal.dtVigFin ? this.parseDate(ncmData.federal.dtVigFin) : null,
        };
        nacionalRulesEntities.push(nationalRule);
      }

      // Preparar regras estaduais
      if (ncmData.state) {
        const stateRule = {
          produtoId: product.id,
          uf: ncmData.state.uf,
          cstCsosn: ncmData.state.cstIcms || '',
          redBcIcms: ncmData.state.reducaoBC || null,
          aliqIcms: ncmData.state.aliquota || null,
          redBcIcmsSt: ncmData.state.reducaoBcSt || null,
          aliqIcmsSt: ncmData.state.aliqIcmsSt || null,
          iva: ncmData.state.iva || null,
          fcp: ncmData.state.aliqFCP || null,
          codBenef: ncmData.state.codigoBenef || null,
          percDifer: ncmData.state.percDiferimento || null,
          pIsencao: ncmData.state.percIsencao || null,
          antecipado: ncmData.state.estd_antecipado || 'N',
          dtVigIni: ncmData.state.dtVigIni ? this.parseDate(ncmData.state.dtVigIni) : null,
          dtVigFin: ncmData.state.dtVigFin ? this.parseDate(ncmData.state.dtVigFin) : null,
        };
        estadualRulesEntities.push(stateRule);
      }
    }

    // Executar inserts em paralelo usando batch
    const insertPromises: Promise<any>[] = [];

    if (nacionalRulesEntities.length > 0) {
      insertPromises.push(
        this.regrasTributosNacionalRepository
          .insert(nacionalRulesEntities)
          .then(() => {
            results.savedNationalRules.push(...response.ncMs.map(() => ({} as any)));
            results.successCount += nacionalRulesEntities.length;
          })
          .catch((error) => {
            this.logger.error(`Erro ao salvar regras nacionais: ${error.message}`);
          })
      );
    }

    if (estadualRulesEntities.length > 0) {
      insertPromises.push(
        this.regrasTributosEstadualRepository
          .insert(estadualRulesEntities)
          .then(() => {
            results.savedStateRules.push(...response.ncMs.map(() => ({} as any)));
            results.successCount += estadualRulesEntities.length;
          })
          .catch((error) => {
            this.logger.error(`Erro ao salvar regras estaduais: ${error.message}`);
          })
      );
    }

    // Aguardar todas as inserções em paralelo
    if (insertPromises.length > 0) {
      await Promise.all(insertPromises);
    }

    // Adicionar produto aos resultados
    if (!results.savedProducts.includes(product)) {
      results.savedProducts.push(product);
    }

    // Atualizar contadores de regras
    await this.updateProductRuleCounters(product.id);
  }

  /**
   * Salva produto na entidade ProdutosRegrasNcm
   * Usa findOrCreate pattern para evitar duplicatas
   */
  private async saveProduto(ncm: string, descricao: string): Promise<ProdutosRegrasNcm | null> {
    try {
      const existingProduct = await this.produtosRegrasRepository.findOne({
        where: { ncm },
      });

      if (existingProduct) {
        return existingProduct;
      }

      const product = this.produtosRegrasRepository.create({
        ncm,
        descricao: descricao || `PROD NCM ${ncm}`
      });

      return await this.produtosRegrasRepository.save(product);
    } catch (error) {
      this.logger.error(`Erro ao salvar produto NCM ${ncm}: ${error.message}`);
      return null;
    }
  }

  /**
   * Atualiza os contadores de quantidade de regras nacionais e estaduais para um produto
   */
  private async updateProductRuleCounters(produtoId: number): Promise<void> {
    try {
      const [quantidadeRegrasFederais, quantidadeRegrasEstaduais] = await Promise.all([
        this.regrasTributosNacionalRepository.count({
          where: { produtoId },
        }),
        this.regrasTributosEstadualRepository.count({
          where: { produtoId },
        }),
      ]);

      await this.produtosRegrasRepository.update(
        { id: produtoId },
        {
          quantidadeRegrasFederais,
          quantidadeRegrasEstaduais,
        }
      );

      //this.logger.log(
    //     `Contadores atualizados para produto ${produtoId}: ${quantidadeRegrasFederais} federais, ${quantidadeRegrasEstaduais} estaduais`
    //   );
    } catch (error) {
      this.logger.error(`Erro ao atualizar contadores do produto ${produtoId}: ${error.message}`);
    }
  }

  /**
   * Parseia datas no formato DD/MM/YYYY
   */
  private parseDate(dateString: string): Date | null {
    if (!dateString || dateString === '01/01/1900') {
      return null;
    }

    const parts = dateString.split('/');
    if (parts.length === 3) {
      const date = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
      if (!isNaN(date.getTime())) {
        return date;
      }
    }

    return null;
  }

  /**
   * Salva a resposta da API GTIN nas entidades GTIN de forma assíncrona
   * Não aguarda a conclusão do salvamento
   */
  private async saveGtinResponseAsync(product: GtinProductData): Promise<void> {
    try {
      const codigoBarras = product.codBarras.replace(/\D/g, '');

      // Buscar ou criar produto GTIN
      let produtoGtin = await this.produtosRegrasGtinRepository.findOne({
        where: { codigoBarras },
      });

      if (!produtoGtin) {
        produtoGtin = await this.produtosRegrasGtinRepository.save({
          codigoBarras,
          descricao: product.descricao,
          ncm: product.pisCofins.ncm,
          quantidadeRegrasFederais: 1,
          quantidadeRegrasEstaduais: 1,
        });
      }

      // Preparar arrays para batch insert
      const nacionalRulesEntities: any[] = [];
      const estadualRulesEntities: any[] = [];

      // Preparar regra nacional (PIS/COFINS)
      if (product.pisCofins) {
        const nationalRule = {
          produtoId: produtoGtin.id,
          cstcstEnt: product.pisCofins.cstEnt || '',
          cstSai: product.pisCofins.cstSai || '',
          aliqPis: product.pisCofins.aliqPis || null,
          aliqCofins: product.pisCofins.aliqCofins || null,
          natRecIsenta: product.pisCofins.natRec || null,
          dtVigIni: null,
          dtVigFin: null,
        };
        nacionalRulesEntities.push(nationalRule);
      }

      // Preparar regra estadual (ICMS)
      if (product.icms) {
        const stateRule = {
          produtoId: produtoGtin.id,
          uf: product.icms.uf,
          cstCsosn: product.icms.cstCsosn || '',
          redBcIcms: product.icms.redBcIcms || null,
          aliqIcms: product.icms.aliqIcms || null,
          redBcIcmsSt: product.icms.redBcIcmsSt || null,
          aliqIcmsSt: product.icms.aliqIcmsSt || null,
          iva: product.icms.iva || null,
          fcp: product.icms.fcp || null,
          codBenef: product.icms.codBenef || null,
          percDifer: product.icms.percDifer || null,
          pIsencao: product.icms.pIsencao || null,
          antecipado: product.icms.antecipado || 'N',
          dtVigIni: product.icms.dtVigIni ? this.parseDate(product.icms.dtVigIni) : null,
          dtVigFin: product.icms.dtVigFin ? this.parseDate(product.icms.dtVigFin) : null,
        };
        estadualRulesEntities.push(stateRule);
      }

      // Executar inserts em paralelo usando batch (sem await)
      const insertPromises: Promise<any>[] = [];

      if (nacionalRulesEntities.length > 0) {
        insertPromises.push(
          this.gtinRegrasTributosNacionalRepository.insert(nacionalRulesEntities),
        );
      }

      if (estadualRulesEntities.length > 0) {
        insertPromises.push(
          this.gtinRegrasTributosEstadualRepository.insert(estadualRulesEntities),
        );
      }

      // Aguardar inserções em paralelo
      if (insertPromises.length > 0) {
        await Promise.all(insertPromises);
      }

      // this.logger.debug(
      //   `GTIN ${codigoBarras} (${product.descricao}) salvo com sucesso em background`,
      // );
    } catch (error) {
      this.logger.error(`Erro ao salvar GTIN ${product.codBarras} em background: ${error.message}`);
    }
  }

  /**
   * Salva a resposta da API GTIN nas entidades GTIN
   */
  private async saveGtinResponse(product: GtinProductData): Promise<ProdutosRegrasGtin | null> {
    try {
      const codigoBarras = product.codBarras.replace(/\D/g, '');

      // Buscar ou criar produto GTIN
      let produtoGtin = await this.produtosRegrasGtinRepository.findOne({
        where: { codigoBarras },
      });

      if (!produtoGtin) {
        produtoGtin = await this.produtosRegrasGtinRepository.save({
          codigoBarras,
          descricao: product.descricao,
          ncm: product.pisCofins.ncm,
          quantidadeRegrasFederais: 1,
          quantidadeRegrasEstaduais: 1,
        });
      }

      // Preparar arrays para batch insert
      const nacionalRulesEntities: any[] = [];
      const estadualRulesEntities: any[] = [];

      // Salvar regra nacional (PIS/COFINS)
      if (product.pisCofins) {
        const nationalRule = {
          produtoId: produtoGtin.id,
          cstcstEnt: product.pisCofins.cstEnt || '',
          cstSai: product.pisCofins.cstSai || '',
          aliqPis: product.pisCofins.aliqPis || null,
          aliqCofins: product.pisCofins.aliqCofins || null,
          natRecIsenta: product.pisCofins.natRec || null,
          dtVigIni: product.pisCofins.cstEnt ? new Date(product.pisCofins.cstEnt) : null,
          dtVigFin: null,
        };
        nacionalRulesEntities.push(nationalRule);
      }

      // Salvar regra estadual (ICMS)
      if (product.icms) {
        const stateRule = {
          produtoId: produtoGtin.id,
          uf: product.icms.uf,
          cstCsosn: product.icms.cstCsosn || '',
          redBcIcms: product.icms.redBcIcms || null,
          aliqIcms: product.icms.aliqIcms || null,
          redBcIcmsSt: product.icms.redBcIcmsSt || null,
          aliqIcmsSt: product.icms.aliqIcmsSt || null,
          iva: product.icms.iva || null,
          fcp: product.icms.fcp || null,
          codBenef: product.icms.codBenef || null,
          percDifer: product.icms.percDifer || null,
          pIsencao: product.icms.pIsencao || null,
          antecipado: product.icms.antecipado || 'N',
          dtVigIni: product.icms.dtVigIni ? this.parseDate(product.icms.dtVigIni) : null,
          dtVigFin: product.icms.dtVigFin ? this.parseDate(product.icms.dtVigFin) : null,
        };
        estadualRulesEntities.push(stateRule);
      }

      // Executar inserts em paralelo usando batch
      const insertPromises: Promise<any>[] = [];

      if (nacionalRulesEntities.length > 0) {
        insertPromises.push(
          this.gtinRegrasTributosNacionalRepository.insert(nacionalRulesEntities),
        );
      }

      if (estadualRulesEntities.length > 0) {
        insertPromises.push(
          this.gtinRegrasTributosEstadualRepository.insert(estadualRulesEntities),
        );
      }

      // Aguardar todas as inserções em paralelo
      if (insertPromises.length > 0) {
        await Promise.all(insertPromises);
      }

      this.logger.debug(
        `GTIN ${codigoBarras} (${product.descricao}) salvo com sucesso`,
      );

      return produtoGtin;
    } catch (error) {
      this.logger.error(`Erro ao salvar GTIN ${product.codBarras}: ${error.message}`);
      throw error;
    }
  }

}


