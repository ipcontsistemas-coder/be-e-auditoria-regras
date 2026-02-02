import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { AnaliseNota } from './analise-nota.entity';
import { NfeItens } from '../../empresa/entities/nfe-itens.entity';

@Entity('analise_nota_itens')
export class AnaliseNotaItens {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'int', nullable: false })
    analyseNotaId: number;

    @ManyToOne(() => AnaliseNota, (nota) => nota.itens)
    @JoinColumn({ name: 'analyseNotaId' })
    analiseNota: AnaliseNota;

    @Column({ type: 'int', nullable: false })
    nfeItemId: number;

    @ManyToOne(() => NfeItens)
    @JoinColumn({ name: 'nfeItemId' })
    nfeItem: NfeItens;

    // DADOS DA NOTA (REFERÊNCIA)
    @Column({ type: 'varchar', length: 10, nullable: true })
    ncm: string;

    @Column({ type: 'varchar', length: 2, nullable: true })
    ufOrigem: string;

    @Column({ type: 'varchar', length: 2, nullable: true })
    ufDestino: string;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    valorTotalItem: number;

    // ICMS
    @Column({ type: 'varchar', length: 4, nullable: true })
    cstIcmsPago: string;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    baseCalcIcmsPago: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true, default: 0 })
    aliqIcmsPago: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    valorIcmsPago: number;

    // ICMS CORRETO (REGRA)
    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true, default: 0 })
    aliqIcmsCorreto: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true, default: 0 })
    redBcIcmsCorreto: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    valorIcmsCorreto: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    diferencaIcms: number; // valorIcmsPago - valorIcmsCorreto

    // PIS
    @Column({ type: 'varchar', length: 4, nullable: true })
    cstPisPago: string;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    valorPisPago: number;

    // PIS CORRETO (REGRA)
    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true, default: 0 })
    aliqPisCorreto: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    valorPisCorreto: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    diferencaPis: number; // valorPisPago - valorPisCorreto

    // COFINS
    @Column({ type: 'varchar', length: 4, nullable: true })
    cstCofinsPago: string;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    valorCofinsPago: number;

    // COFINS CORRETO (REGRA)
    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true, default: 0 })
    aliqCofinsCorreto: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    valorCofinsCorreto: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true, default: 0 })
    diferencaCofins: number; // valorCofinsPago - valorCofinsCorreto

    // RESUMO DO ITEM
    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferenca: number; // diferencaIcms + diferencaPis + diferencaCofins

    @Column({ type: 'boolean', default: false })
    conformidade: boolean;

    @CreateDateColumn()
    criadoEm: Date;
}