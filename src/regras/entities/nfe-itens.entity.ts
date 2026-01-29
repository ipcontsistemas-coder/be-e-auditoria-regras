import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { NfeDados } from './nfe-dados.entity';

@Entity('nfe_itens')
@Index(['chaveAcesso'])
@Index(['chaveAcesso', 'ncm'])
@Index(['chaveAcesso', 'codigoBarras']) // ean ou gtin
export class NfeItens {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({
    type: 'int',
    nullable: true,
  })
  idNfe: number;

  @Column({
    type: 'varchar',
    length: 44,
    nullable: true,
  })
  chaveAcesso: string;

  @ManyToOne(() => NfeDados, (nfe) => nfe.itens)
  @JoinColumn({ name: 'chave_acesso', referencedColumnName: 'chaveAcesso' })
  nfeDados: NfeDados;

  @Column({
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  codigoProduto: string;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  descricao: string;

  @Column({
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  codigoBarras: string;

  @Column({
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  ncm: string;

  @Column({
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  cest: string;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 4,
    nullable: true,
  })
  quantidade: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 4,
    nullable: true,
  })
  valorUnitario: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  valorTotal: number;

  @Column({
    type: 'varchar',
    length: 2,
    nullable: true,
  })
  origemProduto: string;

  @Column({
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  cfop: string;

  @Column({
    type: 'varchar',
    length: 4,
    nullable: true,
  })
  cstIcms: string;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  aliqIcms: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  baseCalcIcms: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  valorIcms: number;

  @Column({
    type: 'varchar',
    length: 4,
    nullable: true,
  })
  cstPis: string;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  baseCalcPis: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  aliqPis: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  valorPis: number;

  @Column({
    type: 'varchar',
    length: 4,
    nullable: true,
  })
  cstCofins: string;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  baseCalcCofins: number;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  aliqCofins: number;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
  })
  valorCofins: number;
}
