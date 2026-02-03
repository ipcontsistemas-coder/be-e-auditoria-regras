import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { RegrasService } from './regras.service';
import { RegrasController } from './regras.controller';
import { NfeDados } from '../empresa/entities/nfe-dados.entity';
import { NfeItens } from '../empresa/entities/nfe-itens.entity';
import { RegrasTributosNacional } from './entities/regras-tributos-nacional.entity';
import { RegrasTributosEstadual } from './entities/regras-tributos-estaduais.entity';
import { ProdutosRegrasNcm } from './entities/produtos-tributaveis-regras-ncm.entity';
import { GtinRegrasTributosEstadual } from './entities/gtin-regras-tributos-estaduais.entity';
import { GtinRegrasTributosNacional } from './entities/gtin-regras-tributos-nacional.entity';
import { ProdutosRegrasGtin } from './entities/gtin-produtos-tributaveis-regras-ncm.entity';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      NfeDados,
      NfeItens,
      RegrasTributosNacional,
      RegrasTributosEstadual,
      ProdutosRegrasNcm,
      ProdutosRegrasGtin,
      GtinRegrasTributosNacional,
      GtinRegrasTributosEstadual
    ]),
  ],
  controllers: [RegrasController],
  providers: [RegrasService],
})
export class RegrasModule { }
