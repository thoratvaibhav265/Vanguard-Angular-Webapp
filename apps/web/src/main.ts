import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { HttpClientModule } from '@angular/common/http';
import { platformBrowserDynamic } from '@angular/platform-browser-dynamic';
import { ReactiveFormsModule } from '@angular/forms';
import { IncomePageComponent } from './app/income/income-page.component';
import { IncomeDialogComponent } from './app/income/income-dialog.component';
import { IncomeSectionComponent } from './app/income/income-section.component';
import { EmploymentIncomeComponent } from './app/income/employment-income/employment-income.component';
import { SocialSecurityIncomeComponent } from './app/income/social-security-income/social-security-income.component';
import { OtherIncomeComponent } from './app/income/other-income/other-income.component';
import { TaxesComponent } from './app/income/taxes/taxes.component';

@NgModule({
  imports: [BrowserModule, HttpClientModule, ReactiveFormsModule],
  declarations: [
    IncomePageComponent, IncomeSectionComponent, IncomeDialogComponent,
    EmploymentIncomeComponent, SocialSecurityIncomeComponent, OtherIncomeComponent, TaxesComponent
  ],
  bootstrap: [IncomePageComponent]
})
class AppModule {}

void platformBrowserDynamic().bootstrapModule(AppModule).catch(console.error);
