import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, In } from 'typeorm';

@Entity('regras_tributos_nacional')
export class RegrasTributosNacional {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 2, nullable: false })
    cstcstEnt: string;

    @Column({ type: 'varchar', length: 2, nullable: false })
    cstSai: string;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    aliqPis: number;

    @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
    aliqCofins: number;

    @Column({ type: 'date', nullable: true })
    dtVigIni: Date;

    @Column({ type: 'date', nullable: true })
    dtVigFin: Date;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
