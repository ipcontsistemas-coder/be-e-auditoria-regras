import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, OneToMany } from 'typeorm';
import { RegrasTributosNacional } from './regras-tributos-nacional.entity';
import { RegrasTributosEstadual } from './regras-tributos-estaduais.entity';

@Entity('produtos_regras_gtin')
@Index(['codigoBarras'])
export class ProdutosRegrasGtin {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 255, nullable: false })
    descricao: string;

    @Column({ type: 'varchar', length: 16, nullable: false })
    codigoBarras: string;

    @Column({ type: 'varchar', length: 10, nullable: false })
    ncm: string;

    @Column({ type: 'int', nullable: false, default: 0 })
    quantidadeRegrasFederais: number;

    @Column({ type: 'int', nullable: false, default: 0 })
    quantidadeRegrasEstaduais: number;

    @OneToMany(() => RegrasTributosNacional, (regra) => regra.produto, { cascade: true })
    regrasTributosNacionais: RegrasTributosNacional[];

    @OneToMany(() => RegrasTributosEstadual, (regra) => regra.produto, { cascade: true })
    regrasTributosEstaduais: RegrasTributosEstadual[];

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;


}