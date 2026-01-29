import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RegrasService } from './regras.service';
import { RegrasController } from './regras.controller';
import { NfeDados } from './entities/nfe-dados.entity';
import { NfeItens } from './entities/nfe-itens.entity';
import { RegrasTributosNacional } from './entities/regras-tributos-nacional.entity';

@Module({
  imports: [TypeOrmModule.forFeature([NfeDados, NfeItens, RegrasTributosNacional])],
  controllers: [RegrasController],
  providers: [RegrasService],
})
export class RegrasModule {}
