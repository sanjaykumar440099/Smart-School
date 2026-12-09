import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { MobileApp } from './app/app';

bootstrapApplication(MobileApp, appConfig).catch((error: unknown) => console.error(error));
