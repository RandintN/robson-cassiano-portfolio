import { bootstrapApplication } from '@angular/platform-browser';
import { provideZonelessChangeDetection } from '@angular/core';
import { FunnelAppComponent } from './app/funnel-app.component';

bootstrapApplication(FunnelAppComponent, {
  providers: [provideZonelessChangeDetection()],
}).catch((err) => console.error(err));
