import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as multer from 'multer';
import { parseStringPromise } from 'xml2js';
import { Readable, Transform } from 'stream';
import * as unzipper from 'unzipper';
import { NfeDados } from './entities/nfe-dados.entity';
import { NfeItens } from './entities/nfe-itens.entity';
import { Empresas } from './entities/empresas.entity';

interface ParsedNFe {
  chaveAcesso: string;
  dataEmissao: Date;
  valorTotal: number;
  cnpjEmitente: string;
  razaoSocialEmitente: string;
  ufOrigem: string;
  cmunicipioOrigem: string;
  cnpjDestinatario: string;
  razaoSocialDestinatario: string;
  ufDestino: string;
  cmunicipioDestino: string;
  tipoNfe: number;
  statusNfe: number;
  modeloNfe: number;
  itens: Array<{
    codigoProduto: string;
    descricao: string;
    codigoBarras: string;
    ncm: string;
    cest: string;
    quantidade: number;
    valorUnitario: number;
    valorTotal: number;
    origemProduto: string;
    cfop: string;
    cstIcms: string;
    aliqIcms: number;
    baseCalcIcms: number;
    valorIcms: number;
    cstPis: string;
    baseCalcPis: number;
    aliqPis: number;
    valorPis: number;
    cstCofins: string;
    baseCalcCofins: number;
    aliqCofins: number;
    valorCofins: number;
  }>;
}

@Injectable()
export class EmpresaService {
  private readonly logger = new Logger(EmpresaService.name);

  constructor(
    @InjectRepository(Empresas)
    private empresasRepository: Repository<Empresas>,
    @InjectRepository(NfeDados)
    private nfeDadosRepository: Repository<NfeDados>,
    @InjectRepository(NfeItens)
    private nfeItensRepository: Repository<NfeItens>,
  ) {}

  /**
   * Upload e parse de arquivo NFe XML
   */
  async uploadNfe(
    file: multer.Express.Multer.File,
    cnpjEmpresa: string,
  ): Promise<{ chaveAcesso: string; totalItens: number }> {
    try {
      if (!file) {
        throw new BadRequestException('Arquivo não fornecido');
      }

      if (!cnpjEmpresa) {
        throw new BadRequestException('CNPJ da empresa é obrigatório');
      }

      // Buscar empresa pelo CNPJ
      const empresa = await this.empresasRepository.findOne({
        where: { cnpj: cnpjEmpresa },
      });

      if (!empresa) {
        throw new BadRequestException(`Empresa com CNPJ ${cnpjEmpresa} não encontrada`);
      }

      // Parse do XML
      const nfeData = await this.parseNfeXml(file.buffer.toString());
      // Verificar se nota já existe
      const notaExistente = await this.nfeDadosRepository.findOne({
        where: { chaveAcesso: nfeData.chaveAcesso },
      });

      if (notaExistente) {
        throw new BadRequestException(
          `Nota com chave de acesso ${nfeData.chaveAcesso} já existe`,
        );
      }

      // Salvar NfeDados
      const nfeDados = this.nfeDadosRepository.create({
        empresa,
        chaveAcesso: nfeData.chaveAcesso,
        valorTotal: nfeData.valorTotal,
        cnpjEmitente: nfeData.cnpjEmitente,
        razaoSocialEmitente: nfeData.razaoSocialEmitente,
        ufOrigem: nfeData.ufOrigem,
        cmunicipioOrigem: nfeData.cmunicipioOrigem,
        cnpjDestinatario: nfeData.cnpjDestinatario,
        razaoSocialDestinatario: nfeData.razaoSocialDestinatario,
        ufDestino: nfeData.ufDestino,
        cmunicipioDestino: nfeData.cmunicipioDestino,
        dataEmissao: nfeData.dataEmissao,
        tipoNfe: nfeData.tipoNfe,
        statusNfe: nfeData.statusNfe,
        modeloNfe: nfeData.modeloNfe,
        processada: false,
        dataImportacao: new Date(),
      });

      const notaSalva = await this.nfeDadosRepository.save(nfeDados);

      // Salvar NfeItens
      const itens = nfeData.itens.map((item) =>
        this.nfeItensRepository.create({
          nfeDados: notaSalva,
          chaveAcesso: nfeData.chaveAcesso,
          codigoProduto: item.codigoProduto,
          descricao: item.descricao,
          codigoBarras: item.codigoBarras,
          ncm: item.ncm,
          cest: item.cest,
          quantidade: item.quantidade,
          valorUnitario: item.valorUnitario,
          valorTotal: item.valorTotal,
          origemProduto: item.origemProduto,
          cfop: item.cfop,
          cstIcms: item.cstIcms,
          aliqIcms: item.aliqIcms,
          baseCalcIcms: item.baseCalcIcms,
          valorIcms: item.valorIcms,
          cstPis: item.cstPis,
          baseCalcPis: item.baseCalcPis,
          aliqPis: item.aliqPis,
          valorPis: item.valorPis,
          cstCofins: item.cstCofins,
          baseCalcCofins: item.baseCalcCofins,
          aliqCofins: item.aliqCofins,
          valorCofins: item.valorCofins,
          situacao: 'PENDENTE',
        }),
      );

      await this.nfeItensRepository.save(itens);

      this.logger.log(
        `NFe ${nfeData.chaveAcesso} carregada com sucesso. ${itens.length} itens importados.`,
      );

      return {
        chaveAcesso: nfeData.chaveAcesso,
        totalItens: itens.length,
      };
    } catch (error) {
      this.logger.error(`Erro ao fazer upload de NFe: ${error.message}`);
      throw error;
    }
  }

  /**
   * Parse do arquivo XML da NFe
   */
  private async parseNfeXml(xmlContent: string): Promise<ParsedNFe> {
    try {
      const parsed = await parseStringPromise(xmlContent, {
        explicitArray: false,
      });

      const nfeProc = parsed.nfeProc;
      const nfe = nfeProc.NFe;
      const infNFe = nfe.infNFe;

      // Extrair dados gerais
      const ide = infNFe.ide;
      const emit = infNFe.emit;
      const dest = infNFe.dest;
      const total = infNFe.total;

      // Extrair chave de acesso do atributo
      const chaveAcesso = infNFe.$.Id.replace('NFe', '');
      // Processar itens
      let detArray = infNFe.det;
      if (!Array.isArray(detArray)) {
        detArray = [detArray];
      }

      const itens = detArray.map((det) => this.parseDetItem(det));

      const nfeData: any = {
        chaveAcesso,
        dataEmissao: new Date(this.parseDataNfe(ide.dhEmi)),
        valorTotal: parseFloat(total.ICMSTot?.vNF),
        cnpjEmitente: emit.CNPJ,
        razaoSocialEmitente: emit.xNome,
        ufOrigem: emit.enderEmit?.UF,
        cmunicipioOrigem: emit.enderEmit?.xMun,
        cnpjDestinatario: dest.CNPJ,
        razaoSocialDestinatario: dest.xNome,
        ufDestino: dest.enderDest?.UF,
        cmunicipioDestino: dest.enderDest?.xMun,
        tipoNfe: parseInt(ide.tpNF),
        statusNfe: parseInt(ide.serie),
        modeloNfe: parseInt(ide.mod),
        itens,
      };
      console.log('NFe:', nfeData.chaveAcesso);

      return nfeData;
    } catch (error) {
      this.logger.error(`Erro ao fazer parse do XML: ${error.message}`);
      throw new BadRequestException(
        `Erro ao processar arquivo XML: ${error.message}`,
      );
    }
  }

  /**
   * Parse de um item (det) da NFe
   */
  private parseDetItem(
    det: any,
  ): ParsedNFe['itens'][0] {
    const prod = det.prod;
    const imposto = det.imposto;

    // Extrair ICMS
    let cstIcms = '';
    let aliqIcms = 0;
    let baseCalcIcms = 0;
    let valorIcms = 0;

    if (imposto.ICMS) {
      const icms = Object.values(imposto.ICMS)[0] as any;
      cstIcms = icms.CST || icms.CSOSN || '';
      aliqIcms = parseFloat(icms.pICMS) || parseFloat(icms.aliqIcms) || 0;
      baseCalcIcms = parseFloat(icms.vBC) || 0;
      valorIcms = parseFloat(icms.vICMS) || 0;
    }

    // Extrair PIS
    let cstPis = '';
    let aliqPis = 0;
    let baseCalcPis = 0;
    let valorPis = 0;

    if (imposto.PIS) {
      const pis = Object.values(imposto.PIS)[0] as any;
      cstPis = pis.CST || '';
      aliqPis = parseFloat(pis.pPIS) || parseFloat(pis.aliqPis) || 0;
      baseCalcPis = parseFloat(pis.vBC) || 0;
      valorPis = parseFloat(pis.vPIS) || 0;
    }

    // Extrair COFINS
    let cstCofins = '';
    let aliqCofins = 0;
    let baseCalcCofins = 0;
    let valorCofins = 0;

    if (imposto.COFINS) {
      const cofins = Object.values(imposto.COFINS)[0] as any;
      cstCofins = cofins.CST || '';
      aliqCofins = parseFloat(cofins.pCOFINS) || parseFloat(cofins.aliqCofins) || 0;
      baseCalcCofins = parseFloat(cofins.vBC) || 0;
      valorCofins = parseFloat(cofins.vCOFINS) || 0;
    }

    return {
      codigoProduto: prod.cProd,
      descricao: prod.xProd,
      codigoBarras: prod.cEAN || '',
      ncm: prod.NCM,
      cest: prod.CEST || '',
      quantidade: parseFloat(prod.qCom),
      valorUnitario: parseFloat(prod.vUnCom),
      valorTotal: parseFloat(prod.vProd),
      origemProduto: prod.orig || '0',
      cfop: prod.CFOP,
      cstIcms,
      aliqIcms,
      baseCalcIcms,
      valorIcms,
      cstPis,
      baseCalcPis,
      aliqPis,
      valorPis,
      cstCofins,
      baseCalcCofins,
      aliqCofins,
      valorCofins,
    };
  }

  /**
   * Converte data NFe (YYYY-MM-DD) para Date
   */
  private parseDataNfe(dataStr: string): string {
    // Espera formato YYYYMMDD
    if (dataStr.length === 8) {
      const year = dataStr.substring(0, 4);
      const month = dataStr.substring(4, 6);
      const day = dataStr.substring(6, 8);
      return `${year}-${month}-${day}`;
    }
    return dataStr;
  }

  /**
   * Upload e parse de arquivo ZIP contendo múltiplas NFes XML
   */
  async uploadNfeZip(
    file: multer.Express.Multer.File,
    cnpjEmpresa: string,
  ): Promise<{
    totalArquivos: number;
    sucessos: number;
    erros: number;
    detalhes: Array<{
      arquivo: string;
      sucesso: boolean;
      chaveAcesso?: string;
      totalItens?: number;
      erro?: string;
    }>;
  }> {
    try {
      if (!file) {
        throw new BadRequestException('Arquivo ZIP não fornecido');
      }

      if (!cnpjEmpresa) {
        throw new BadRequestException('CNPJ da empresa é obrigatório');
      }

      // Buscar empresa pelo CNPJ
      const empresa = await this.empresasRepository.findOne({
        where: { cnpj: cnpjEmpresa },
      });

      if (!empresa) {
        throw new BadRequestException(`Empresa com CNPJ ${cnpjEmpresa} não encontrada`);
      }

      // Extrair arquivos do ZIP
      const arquivos = await this.extrairArquivosZip(file.buffer);
      const detalhes: Array<{
        arquivo: string;
        sucesso: boolean;
        chaveAcesso?: string;
        totalItens?: number;
        erro?: string;
      }> = [];
      let sucessos = 0;
      let erros = 0;

      // Processar cada arquivo XML encontrado
      for (const { nomeArquivo, conteudo } of arquivos) {
        try {
          // Ignorar arquivos que não são XML
          if (!nomeArquivo.toLowerCase().endsWith('.xml')) {
            continue;
          }

          // Parse do XML
          const nfeData = await this.parseNfeXml(conteudo);

          // Verificar se nota já existe
          const notaExistente = await this.nfeDadosRepository.findOne({
            where: { chaveAcesso: nfeData.chaveAcesso },
          });

          if (notaExistente) {
            detalhes.push({
              arquivo: nomeArquivo,
              sucesso: false,
              erro: `Nota com chave de acesso ${nfeData.chaveAcesso} já existe`,
            });
            erros++;
            continue;
          }

          // Salvar NfeDados
          const nfeDados = this.nfeDadosRepository.create({
            empresa,
            chaveAcesso: nfeData.chaveAcesso,
            valorTotal: nfeData.valorTotal,
            cnpjEmitente: nfeData.cnpjEmitente,
            razaoSocialEmitente: nfeData.razaoSocialEmitente,
            ufOrigem: nfeData.ufOrigem,
            cmunicipioOrigem: nfeData.cmunicipioOrigem,
            cnpjDestinatario: nfeData.cnpjDestinatario,
            razaoSocialDestinatario: nfeData.razaoSocialDestinatario,
            ufDestino: nfeData.ufDestino,
            cmunicipioDestino: nfeData.cmunicipioDestino,
            dataEmissao: nfeData.dataEmissao,
            tipoNfe: nfeData.tipoNfe,
            statusNfe: nfeData.statusNfe,
            modeloNfe: nfeData.modeloNfe,
            processada: false,
            dataImportacao: new Date(),
          });

          const notaSalva = await this.nfeDadosRepository.save(nfeDados);

          // Salvar NfeItens
          const itens = nfeData.itens.map((item) =>
            this.nfeItensRepository.create({
              nfeDados: notaSalva,
              chaveAcesso: nfeData.chaveAcesso,
              codigoProduto: item.codigoProduto,
              descricao: item.descricao,
              codigoBarras: item.codigoBarras,
              ncm: item.ncm,
              cest: item.cest,
              quantidade: item.quantidade,
              valorUnitario: item.valorUnitario,
              valorTotal: item.valorTotal,
              origemProduto: item.origemProduto,
              cfop: item.cfop,
              cstIcms: item.cstIcms,
              aliqIcms: item.aliqIcms,
              baseCalcIcms: item.baseCalcIcms,
              valorIcms: item.valorIcms,
              cstPis: item.cstPis,
              baseCalcPis: item.baseCalcPis,
              aliqPis: item.aliqPis,
              valorPis: item.valorPis,
              cstCofins: item.cstCofins,
              baseCalcCofins: item.baseCalcCofins,
              aliqCofins: item.aliqCofins,
              valorCofins: item.valorCofins,
              situacao: 'PENDENTE',
            }),
          );

          await this.nfeItensRepository.save(itens);

          detalhes.push({
            arquivo: nomeArquivo,
            sucesso: true,
            chaveAcesso: nfeData.chaveAcesso,
            totalItens: itens.length,
          });

          sucessos++;

          this.logger.log(
            `NFe ${nfeData.chaveAcesso} carregada com sucesso. ${itens.length} itens importados.`,
          );
        } catch (error) {
          erros++;
          detalhes.push({
            arquivo: nomeArquivo,
            sucesso: false,
            erro: error.message,
          });
          this.logger.error(
            `Erro ao processar ${nomeArquivo}: ${error.message}`,
          );
        }
      }

      return {
        totalArquivos: arquivos.filter((a) => a.nomeArquivo.toLowerCase().endsWith('.xml')).length,
        sucessos,
        erros,
        detalhes,
      };
    } catch (error) {
      this.logger.error(`Erro ao fazer upload de ZIP de NFes: ${error.message}`);
      throw error;
    }
  }

  /**
   * Extrai arquivos XML de um arquivo ZIP
   */
  private async extrairArquivosZip(
    buffer: Buffer,
  ): Promise<Array<{ nomeArquivo: string; conteudo: string }>> {
    return new Promise((resolve, reject) => {
      const arquivos: Array<{ nomeArquivo: string; conteudo: string }> = [];
      const readable = Readable.from(buffer);

      readable
        .pipe(unzipper.Parse())
        .on('entry', (entry) => {
          const fileName = entry.path;
          let fileContent = '';

          entry.on('data', (chunk: Buffer) => {
            fileContent += chunk.toString('utf-8');
          });

          entry.on('end', () => {
            if (!fileName.startsWith('__MACOSX') && !fileName.endsWith('/')) {
              arquivos.push({
                nomeArquivo: fileName,
                conteudo: fileContent,
              });
            }
          });

          entry.on('error', (error) => {
            reject(new BadRequestException(`Erro ao ler entrada do ZIP: ${error.message}`));
          });
        })
        .on('error', (error) => {
          reject(
            new BadRequestException(`Erro ao processar arquivo ZIP: ${error.message}`),
          );
        })
        .on('finish', () => {
          resolve(arquivos);
        });
    });
  }
}
