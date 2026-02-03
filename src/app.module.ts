import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { RegrasModule } from './regras/regras.module';
import { Empresas } from './empresa/entities/empresas.entity';
import { NfeDados } from './empresa/entities/nfe-dados.entity';
import { NfeItens } from './empresa/entities/nfe-itens.entity';
import { ProdutosRegrasNcm } from './regras/entities/produtos-tributaveis-regras-ncm.entity';
import { RegrasTributosNacional } from './regras/entities/regras-tributos-nacional.entity';
import { RegrasTributosEstadual } from './regras/entities/regras-tributos-estaduais.entity';
import { AnaliseModule } from './analise/analise.module';
import { AnaliseEmpresa } from './analise/entities/analise-empresa.entity';
import { AnaliseNota } from './analise/entities/analise-nota.entity';
import { AnaliseNotaItens } from './analise/entities/analise-nota-itens.entity';
import { EmpresaModule } from './empresa/empresa.module';
import { GtinRegrasTributosEstadual } from './regras/entities/gtin-regras-tributos-estaduais.entity';
import { GtinRegrasTributosNacional } from './regras/entities/gtin-regras-tributos-nacional.entity';
import { ProdutosRegrasGtin } from './regras/entities/gtin-produtos-tributaveis-regras-ncm.entity';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DATABASE_HOST,
      port: parseInt(process.env.DATABASE_PORT, 10) || 3306,
      username: process.env.DATABASE_USER,
      password: process.env.DATABASE_PASSWORD,
      database: process.env.DATABASE_NAME,      
      entities: [
        Empresas,
        NfeDados,
        NfeItens,
        ProdutosRegrasNcm,
        RegrasTributosNacional,
        RegrasTributosEstadual,
        ProdutosRegrasGtin,
        GtinRegrasTributosNacional,
        GtinRegrasTributosEstadual,
        AnaliseEmpresa,
        AnaliseNota,
        AnaliseNotaItens
      ],
      synchronize: true
    }),
    RegrasModule,
    AnaliseModule,
    EmpresaModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
