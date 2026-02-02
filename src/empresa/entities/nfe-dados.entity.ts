import { Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToOne, Index, In, JoinColumn } from 'typeorm';
import { Empresas } from './empresas.entity';
import { NfeItens } from './nfe-itens.entity';

@Entity('nfe_dados')
@Index(['cnpjEmitente'])
@Index(['cnpjDestinatario'])
export class NfeDados {
    @PrimaryGeneratedColumn()
    id: number;

    // relation to empresas
    @Column({ type: 'int', nullable: false })
    empresaId: number;

    @ManyToOne(() => Empresas, (empresa) => empresa.nfeDados)
    @JoinColumn({ name: 'empresaId' })
    empresa: Empresas;

    @Column({
        type: 'varchar',
        length: 44,
        unique: true,
    })
    chaveAcesso: string;

    @Column({
        type: 'decimal',
        precision: 15,
        scale: 2,
        nullable: true,
    })
    valorTotal: number;

    @Column({
        type: 'varchar',
        length: 14,
        nullable: true,
    })
    cnpjEmitente: string;

    @Column({
        type: 'varchar',
        length: 255,
        nullable: true,
    })
    razaoSocialEmitente: string;

    @Column({
        type: 'varchar',
        length: 2,
        nullable: true,
    })
    ufOrigem: string;

    @Column({
        type: 'varchar',
        length: 45,
        nullable: true,
    })
    cmunicipioOrigem: string;

    @Column({
        type: 'varchar',
        length: 2,
        nullable: true,
    })
    ufDestino: string;

    @Column({
        type: 'varchar',
        length: 45,
        nullable: true,
    })
    cmunicipioDestino: string;

    @Column({
        type: 'datetime',
        nullable: true,
    })
    dataEmissao: Date;

    @Column({
        type: 'varchar',
        length: 14,
        nullable: true,
    })
    cnpjDestinatario: string;

    @Column({
        type: 'varchar',
        length: 255,
        nullable: true,
    })
    razaoSocialDestinatario: string;

    @Column({
        type: 'datetime',
        nullable: true,
    })
    dataImportacao: Date;

    @Column({
        type: 'int',
        nullable: true,
    })
    tipoNfe: number;

    @Column({
        type: 'int',
        nullable: true,
    })
    statusNfe: number;

    @Column({
        type: 'int',
        nullable: true,
    })
    modeloNfe: number;

    @OneToMany(() => NfeItens, (item) => item.nfeDados)
    itens: NfeItens[];

    @Column({
        type: 'boolean',
        default: false,
    })
    processada: boolean;

    @Column({
        type: 'timestamp',
        nullable: true,
    })
    processadaAt: Date;

    @Column({
        type: 'timestamp',
        default: () => 'CURRENT_TIMESTAMP',
    })
    createdAt: Date;
}
