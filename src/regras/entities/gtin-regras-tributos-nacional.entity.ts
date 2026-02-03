import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn, ForeignKey } from 'typeorm';
import { ProdutosRegrasNcm } from './produtos-tributaveis-regras-ncm.entity';

@Entity('gtin_regras_tributos_nacional')
@Index(['cstcstEnt'])
@Index(['cstSai'])
@Index(['produtoId'])
export class GtinRegrasTributosNacional {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'int', nullable: true })
    produtoId: number;

    @ManyToOne(() => ProdutosRegrasNcm, (produto) => produto.regrasTributosNacionais, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'produtoId' })
    produto: ProdutosRegrasNcm;

    @Column({ type: 'varchar', length: 2, nullable: false })
    cstcstEnt: string;

    @Column({ type: 'varchar', length: 2, nullable: false })
    cstSai: string;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    aliqPis: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    aliqCofins: number;

    @Column({ type: 'varchar', length: 10, nullable: true })
    natRecIsenta: string;

    @Column({ type: 'date', nullable: true })
    dtVigIni: Date;

    @Column({ type: 'date', nullable: true })
    dtVigFin: Date;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
