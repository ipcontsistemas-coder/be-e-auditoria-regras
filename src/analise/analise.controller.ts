import { Controller, Post, Query } from '@nestjs/common';
import { AnaliseService } from './analise.service';

@Controller('analise')
export class AnaliseController {
  constructor(private readonly analiseService: AnaliseService) {}

  @Post('processar')
  async processarNotasPendentes(
    @Query('cnpj') cnpjEmpresa?: string,
  ) {
    return await this.analiseService.processarNotasPendentes(cnpjEmpresa);
  }
}
