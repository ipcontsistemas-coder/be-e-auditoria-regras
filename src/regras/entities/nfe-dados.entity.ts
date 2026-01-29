import { Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToOne, Index, In } from 'typeorm';
import { NfeItens } from './nfe-itens.entity';
import { Empresas } from './empresas.entity';

@Entity('nfe_dados')
@Index(['chaveAcesso'])
@Index(['cnpjEmitente'])
@Index(['cnpjDestinatario'])
export class NfeDados {
    @PrimaryGeneratedColumn()
    id: number;

    // relation to empresas
    @ManyToOne(() => Empresas, (empresa) => empresa.nfeDados)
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

    // createAt column
    @Column({
        type: 'timestamp',
        default: () => 'CURRENT_TIMESTAMP',
    })
    createdAt: Date;
}
