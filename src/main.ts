import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Configurar Swagger
  const config = new DocumentBuilder()
    .setTitle('E-Auditoria Regras API')
    .setDescription('API para importação e gerenciamento de regras tributárias NCM da plataforma e-auditoria')
    .setVersion('1.0.0')
    .addTag('Regras', 'Endpoints para gerenciar regras tributárias')
    .setContact('E-Auditoria', 'https://e-auditoria.com.br', 'admin@e-auditoria.com.br')
    .setLicense('MIT', 'https://opensource.org/licenses/MIT')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document, {
    swaggerOptions: {
      persistAuthorization: true,
      displayOperationId: true,
    },
    customCss: '.swagger-ui .topbar { display: none }',
  });

  await app.listen(3000);
  console.log(`
╔════════════════════════════════════════════════════════════════╗
║           E-Auditoria Regras API - Servidor Iniciado          ║
╠════════════════════════════════════════════════════════════════╣
║ Aplicação rodando em: http://localhost:3000                   ║
║ Documentação Swagger: http://localhost:3000/api               ║
╚════════════════════════════════════════════════════════════════╝
  `);
}
bootstrap();
