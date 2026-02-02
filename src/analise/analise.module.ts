import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnaliseService } from './analise.service';
import { AnaliseController } from './analise.controller';

import { ProdutosRegrasNcm } from '../regras/entities/produtos-tributaveis-regras-ncm.entity';
import { RegrasTributosEstadual } from '../regras/entities/regras-tributos-estaduais.entity';
import { RegrasTributosNacional } from '../regras/entities/regras-tributos-nacional.entity';
import { AnaliseNota } from './entities/analise-nota.entity';
import { AnaliseNotaItens } from './entities/analise-nota-itens.entity';
import { AnaliseEmpresa } from './entities/analise-empresa.entity';
import { NfeDados } from 'src/empresa/entities/nfe-dados.entity';
import { NfeItens } from 'src/empresa/entities/nfe-itens.entity';
import { Empresas } from 'src/empresa/entities/empresas.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      NfeDados,
      NfeItens,
      ProdutosRegrasNcm,
      RegrasTributosEstadual,
      RegrasTributosNacional,
      AnaliseNota,
      AnaliseNotaItens,
      AnaliseEmpresa,
      Empresas,
    ]),
  ],
  controllers: [AnaliseController],
  providers: [AnaliseService],
})
export class AnaliseModule {}
