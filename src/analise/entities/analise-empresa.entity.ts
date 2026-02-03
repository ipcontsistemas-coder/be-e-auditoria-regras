import { Entity, PrimaryGeneratedColumn, Column, OneToMany, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Empresas } from '../../empresa/entities/empresas.entity';
import { AnaliseNota } from './analise-nota.entity';

@Entity('analise_empresa')
export class AnaliseEmpresa {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'int', nullable: false })
    empresaId: number;

    @ManyToOne(() => Empresas)
    @JoinColumn({ name: 'empresaId' })
    empresa: Empresas;

    // @OneToMany(() => AnaliseNota, (nota) => nota.analiseEmpresa)
    // notas: AnaliseNota[];

    @Column({ type: 'int', default: 0 })
    totalNotasAnalisadas: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferencaIcms: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferencaPis: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferencaCofins: number;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    totalDiferenca: number;

    @CreateDateColumn()
    criadoEm: Date;

    @UpdateDateColumn()
    atualizadoEm: Date;
}