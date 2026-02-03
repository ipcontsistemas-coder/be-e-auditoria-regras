import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';
import { ProdutosRegrasNcm } from './produtos-tributaveis-regras-ncm.entity';

@Entity('gtin_regras_tributos_estadual')
@Index(['uf'])
@Index(['cstCsosn'])
@Index(['produtoId'])
export class GtinRegrasTributosEstadual {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'int', nullable: true })
    produtoId: number;

    @ManyToOne(() => ProdutosRegrasNcm, (produto) => produto.regrasTributosEstaduais, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'produtoId' })
    produto: ProdutosRegrasNcm;

    @Column({ type: 'varchar', length: 2, nullable: false })
    uf: string;

    @Column({ type: 'varchar', length: 3, nullable: true })
    cstCsosn: string;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    redBcIcms: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    aliqIcms: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    redBcIcmsSt: number; // substituição tributaria

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    aliqIcmsSt: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    iva: number; // margem/imposto de valor agregado

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    fcp: number; // fundo de combate a pobreza

    @Column({ type: "varchar", length: 20, nullable: true })
    codBenef: string;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    percDifer: number; // percentual de diferimento

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    pIsencao: number; // percentual de isenção

    @Column({ type: 'varchar', length: 2, nullable: true })
    antecipado: string; // "S" ou "N"

    @Column({ type: 'date', nullable: true })
    dtVigIni: Date;

    @Column({ type: 'date', nullable: true })
    dtVigFin: Date;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;

}
