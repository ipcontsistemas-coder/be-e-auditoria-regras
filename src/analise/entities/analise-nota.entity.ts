import { Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToOne, JoinColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { AnaliseNotaItens } from './analise-nota-itens.entity';
import { NfeDados } from '../../empresa/entities/nfe-dados.entity';
import { AnaliseEmpresa } from './analise-empresa.entity';

@Entity('analise_nota')
export class AnaliseNota {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'int', nullable: true })
    analiseEmpresaId: number;

    // @ManyToOne(() => AnaliseEmpresa, (empresa) => empresa.notas)
    // @JoinColumn({ name: 'analiseEmpresaId' })
    // analiseEmpresa: AnaliseEmpresa;

    @Column({ type: 'int', nullable: false })
    nfeDadosId: number;

    @ManyToOne(() => NfeDados)
    @JoinColumn({ name: 'nfeDadosId' })
    nfeDados: NfeDados;

    @Column({ type: 'varchar', length: 44, nullable: false, unique: true })
    chaveAcesso: string;

    @OneToMany(() => AnaliseNotaItens, (item) => item.analiseNota, { cascade: true })
    itens: AnaliseNotaItens[];

    @Column({ type: 'varchar', length: 2, nullable: true })
    ufOrigem: string;

    @Column({ type: 'varchar', length: 2, nullable: true })
    ufDestino: string;

    @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
    valorTotalNota: number;

    @Column({ type: 'int', default: 0 })
    quantidadeItensAnalisados: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferencaIcms: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferencaPis: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferencaCofins: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferenca: number;

    @Column({ type: 'varchar', length: 20, default: 'PENDENTE' })
    status: string; // PENDENTE, CONFORME, NÃO_CONFORME, PARCIAL

    @CreateDateColumn()
    criadoEm: Date;

    @UpdateDateColumn()
    atualizadoEm: Date;
}