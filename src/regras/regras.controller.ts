import { Controller, Post, Get, Body, Query, Param, Logger, BadRequestException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags, ApiInternalServerErrorResponse, ApiParam, ApiNotFoundResponse } from '@nestjs/swagger';
import { RegrasService } from './regras.service';
import { ImportNCMResponseSuccess, ImportNCMResponseError_HTTP } from './dto/import-ncm.dto';

@ApiTags('Regras')
@Controller('regras')
export class RegrasController {
  private readonly logger = new Logger(RegrasController.name);

  constructor(private readonly regrasService: RegrasService) {}

  @Get('ncm/:ncm')
  @ApiOperation({
    summary: 'Consultar todas as regras de um NCM',
    description: `
Retorna um produto NCM com todas as suas regras tributárias nacionais e estaduais associadas.

**Funcionamento:**
- Busca o produto pelo código NCM
- Retorna o produto com todos os relacionamentos (regras nacionais e estaduais)
- Inclui contadores de quantas regras estão associadas

**Resposta:**
- Produto com seus dados básicos
- Array de regras nacionais (federais)
- Array de regras estaduais
    `,
  })
  @ApiParam({
    name: 'ncm',
    description: 'Código NCM (com ou sem formatação)',
    example: '01013100',
  })
  @ApiResponse({
    status: 200,
    description: 'Retorna o produto com todas as suas regras',
    schema: {
      example: {
        id: 1,
        ncm: '01013100',
        descricao: 'Cavalos reprodutores de raça pura',
        quantidadeRegrasFederais: 2,
        quantidadeRegrasEstaduais: 2,
        regrasTributosNacionais: [
          {
            id: 1,
            produtoId: 1,
            cstcstEnt: '07',
            cstSai: '07',
            aliqPis: 1.65,
            aliqCofins: 7.6,
            natRecIsenta: null,
            dtVigIni: '2024-01-01',
            dtVigFin: null,
          },
        ],
        regrasTributosEstaduais: [
          {
            id: 1,
            produtoId: 1,
            uf: 'SP',
            cstCsosn: '00',
            redBcIcms: 0,
            aliqIcms: 18,
            redBcIcmsSt: null,
            aliqIcmsSt: null,
            iva: null,
            fcp: 0,
            codBenef: null,
            percDifer: null,
            pIsencao: null,
            antecipado: 'N',
            dtVigIni: '2024-01-01',
            dtVigFin: null,
          },
        ],
        createdAt: '2024-01-15',
        updatedAt: '2024-01-15',
      },
    },
  })
  @ApiNotFoundResponse({
    description: 'NCM não encontrado',
    schema: {
      example: {
        message: 'NCM 01013100 não encontrado',
        error: 'Not Found',
        statusCode: 404,
      },
    },
  })
  async consultarRegrasNCM(@Param('ncm') ncm: string): Promise<any> {
    try {
      this.logger.log(`Consultando regras do NCM: ${ncm}`);
      const result = await this.regrasService.consultarRegrasNCM(ncm);
      
      if (!result) {
        throw new NotFoundException({
          success: false,
          message: `NCM ${ncm} não encontrado`,
        });
      }

      return {
        success: true,
        message: 'Regras do NCM consultadas com sucesso',
        data: result,
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(`Erro ao consultar regras do NCM: ${error.message}`);
      throw new InternalServerErrorException({
        success: false,
        message: `Erro ao consultar regras do NCM: ${error.message}`,
        error: error.message,
      });
    }
  }

  @Post('import-ncm')
  @ApiOperation({
    summary: 'Importar NCMs da plataforma e-auditoria',
    description: `
Importa Códigos NCM de um arquivo CSV, consulta as regras tributárias na API da plataforma e-auditoria e salva os dados nas entidades do banco de dados.

**Funcionamento:**
- Lê o arquivo CSV (padrão: src/regras/ncm_importar_regras_teste.csv)
- Divide os NCMs em lotes de até 8.000 itens
- Faz requisição POST para a API: https://consultatributos.e-auditoria.com.br:8443/portal_imendes/v1/public/ConsultNCM
- Salva as respostas nas entidades: ProdutosRegrasNcm, RegrasTributosNacional e RegrasTributosEstadual

**Headers obrigatórios na requisição:**
- tokensession (variável REGRAS_TOKEN)
- email: "usuario"
- userId (variável REGRAS_USER_ID)

**Limites:**
- Máximo 8.000 NCMs por requisição
- Múltiplas requisições são feitas automaticamente se necessário
    `,
  })
  @ApiQuery({
    name: 'csvPath',
    required: false,
    description: 'Caminho opcional para arquivo CSV customizado. Padrão: src/regras/ncm_importar_regras_teste.csv',
    example: 'src/regras/ncm_importar_regras.csv',
  })
  @ApiResponse({
    status: 201,
    type: ImportNCMResponseSuccess,
    description: 'Importação de NCMs realizada com sucesso. Retorna detalhes dos resultados.',
  })
  @ApiInternalServerErrorResponse({
    type: ImportNCMResponseError_HTTP,
    description: 'Erro durante o processamento da importação. Pode incluir erro de arquivo não encontrado ou falha na requisição à API.',
  })
  async importNCM(@Query('csvPath') csvPath?: string): Promise<any> {
    try {
      this.logger.log('Iniciando importação de NCMs...');
      const result = await this.regrasService.importNCMsFromCSV(csvPath);
      return {
        success: true,
        message: 'Importação de NCMs realizada com sucesso',
        data: result,
      };
    } catch (error) {
      this.logger.error(`Erro na importação: ${error.message}`);
      throw new InternalServerErrorException({
        success: false,
        message: `Erro ao importar NCMs: ${error.message}`,
        error: error.message,
      });
    }
  }
}

