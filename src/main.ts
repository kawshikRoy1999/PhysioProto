import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { setupFluent } from './app/fluent/fluent-setup';
import { installFluentShadowStyles } from './app/shared/fluent-shadow-styles';

setupFluent();
installFluentShadowStyles();

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
