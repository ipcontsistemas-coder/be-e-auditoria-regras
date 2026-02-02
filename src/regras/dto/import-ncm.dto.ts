import { ApiProperty } from '@nestjs/swagger';

export class ImportNCMResponseError {
  @ApiProperty({
    example: '01012900',
    description: 'Código do NCM que gerou erro',
  })
  ncm: string;

  @ApiProperty({
    example: 'Erro na requisição à API',
    description: 'Mensagem de erro',
  })
  error: string;
}

export class ImportNCMResult {
  @ApiProperty({
    example: 100,
    description: 'Total de NCMs processados',
  })
  totalProcessed: number;

  @ApiProperty({
    example: 98,
    description: 'Quantidade de NCMs salvos com sucesso',
  })
  successCount: number;

  @ApiProperty({
    example: 2,
    description: 'Quantidade de NCMs com erro',
  })
  errorCount: number;

  @ApiProperty({
    example: 1,
    description: 'Quantidade de lotes processados',
  })
  batchesProcessed: number;

  @ApiProperty({
    type: [ImportNCMResponseError],
    description: 'Array com erros detalhados',
  })
  errors: ImportNCMResponseError[];

  @ApiProperty({
    example: [],
    description: 'Produtos salvos',
    isArray: true,
  })
  savedProducts: any[];

  @ApiProperty({
    example: [],
    description: 'Regras nacionais (federais) salvas',
    isArray: true,
  })
  savedNationalRules: any[];

  @ApiProperty({
    example: [],
    description: 'Regras estaduais salvas',
    isArray: true,
  })
  savedStateRules: any[];
}

export class ImportNCMResponseSuccess {
  @ApiProperty({
    example: true,
    description: 'Indica se a operação foi bem-sucedida',
  })
  success: boolean;

  @ApiProperty({
    example: 'Importação de NCMs realizada com sucesso',
    description: 'Mensagem de sucesso',
  })
  message: string;

  @ApiProperty({
    type: ImportNCMResult,
    description: 'Dados detalhados da importação',
  })
  data: ImportNCMResult;
}

export class ImportNCMResponseError_HTTP {
  @ApiProperty({
    example: false,
    description: 'Indica falha na operação',
  })
  success: boolean;

  @ApiProperty({
    example: 'Erro ao importar NCMs: ...',
    description: 'Mensagem de erro',
  })
  message: string;

  @ApiProperty({
    example: 'Arquivo não encontrado',
    description: 'Detalhes do erro',
  })
  error: string;
}
