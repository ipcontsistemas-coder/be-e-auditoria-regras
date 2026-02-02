import { Entity, PrimaryGeneratedColumn, Column, OneToMany, CreateDateColumn } from 'typeorm';
import { NfeDados } from './nfe-dados.entity';

@Entity('empresas')
export class Empresas {
    @PrimaryGeneratedColumn()
    id: number;

    // name
    @Column({nullable: false})
    name: string;

    // cnpj
    @Column({nullable: false, unique: true})
    cnpj: string;
    
    // activity
    @Column({nullable: false})
    activity: string; // "VAREJO", "FARMA", "INDUSTRIA", "ATACADO"

    // taxRegime
    @Column({nullable: false})
    taxRegime: number; // "LUCRO_PRESUMIDO" (1), "LUCRO_REAL" (0)

    // nfe dados relationship
    @OneToMany(() => NfeDados, (nfeDados) => nfeDados.empresa)
    nfeDados: NfeDados[];
    

    @CreateDateColumn()
    createdAt: Date;

}