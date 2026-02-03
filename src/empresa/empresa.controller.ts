import { Controller, Post, UseInterceptors, UploadedFile, Query, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as multer from 'multer';
import { EmpresaService } from './empresa.service';

@Controller('empresa')
export class EmpresaController {
  constructor(private readonly empresaService: EmpresaService) {}

  @Post('upload-nfe')
  @UseInterceptors(FileInterceptor('file'))
  async uploadNfe(
    @UploadedFile() file: multer.Express.Multer.File,
    @Query('cnpj') cnpj: string,
  ) {
    console.log('CNPJ recebido:', cnpj);
    console.log('Arquivo recebido:', file ? file.originalname : 'Nenhum arquivo');
    if (!cnpj) {
      throw new BadRequestException('CNPJ da empresa é obrigatório (query param: cnpj)');
    }

    return await this.empresaService.uploadNfe(file, cnpj);
  }

  @Post('upload-nfe-zip')
  @UseInterceptors(FileInterceptor('file'))
  async uploadNfeZip(
    @UploadedFile() file: multer.Express.Multer.File,
    @Query('cnpj') cnpj: string,
  ) {
    console.log('CNPJ recebido:', cnpj);
    console.log('Arquivo ZIP recebido:', file ? file.originalname : 'Nenhum arquivo');
    if (!cnpj) {
      throw new BadRequestException('CNPJ da empresa é obrigatório (query param: cnpj)');
    }

    return await this.empresaService.uploadNfeZip(file, cnpj);
  }
}
