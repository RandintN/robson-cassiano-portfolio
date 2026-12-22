import { bootstrapApplication } from '@angular/platform-browser';
import { inject, provideAppInitializer, provideZonelessChangeDetection } from '@angular/core';
import { AppComponent } from './app.component';
import { LanguageService } from './app/services/language.service';

bootstrapApplication(AppComponent, {
  providers: [
    provideZonelessChangeDetection(),
    provideAppInitializer(() => inject(LanguageService).loadTranslations()),
  ],
}).catch((err) => console.error(err));
