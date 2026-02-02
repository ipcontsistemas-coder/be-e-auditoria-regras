import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmpresaService } from './empresa.service';
import { EmpresaController } from './empresa.controller';
import { Empresas } from './entities/empresas.entity';
import { NfeDados } from './entities/nfe-dados.entity';
import { NfeItens } from './entities/nfe-itens.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Empresas,
      NfeDados,
      NfeItens,
    ]),
  ],
  controllers: [EmpresaController],
  providers: [EmpresaService],
})
export class EmpresaModule {}
