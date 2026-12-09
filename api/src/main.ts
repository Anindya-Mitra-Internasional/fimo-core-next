import 'reflect-metadata';
import { OverviewController } from './overview';
import { ExpirationController } from './expiration';
import { NotificationsController } from './notifications';
import { RecapController } from './recap';
import { IncomeController } from './income';
import { FilesController } from './files';
import { BookingController } from './booking';
import { SessionController } from './session';
import { PricingController } from './pricing';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { BusController } from './buses';
import { migrate } from './db';

@Module({controllers:[OverviewController,BusController,PricingController,BookingController,FilesController,IncomeController,RecapController,NotificationsController,ExpirationController,SessionController]})
class AppModule {}
async function start() {
  if (!process.env.DATABASE_URL || !process.env.WEB_ORIGIN) throw new Error('DATABASE_URL and WEB_ORIGIN are required');
  await migrate();
  const app=await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  await app.listen(Number(process.env.PORT ?? 3001),'0.0.0.0');
}
start().catch(error=>{console.error(error);process.exit(1);});
