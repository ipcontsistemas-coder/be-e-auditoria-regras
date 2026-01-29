import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('produtos_regras')
@Index(['ncm'])
@Index(['codBarras'])
@Index(['ncm', 'codBarras'])
export class ProdutosRegras {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 255, nullable: false })
    descricao: string;

    @Column({ type: 'varchar', length: 10, nullable: true })
    ncm: string;

    @Column({ type: 'varchar', length: 50, nullable: true })
    codBarras: string;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;


}