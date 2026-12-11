import { Component } from '@angular/core';
import { IncomeDialogConfig } from '../income-dialog.component';

@Component({
  selector: 'app-taxes',
  templateUrl: './taxes.component.html',
  styleUrls: ['./taxes.component.css']
})
export class TaxesComponent {
  noticeOpen = false;
  readonly taxNotice: IncomeDialogConfig = {
    title: 'Tax Notice',
    notice: 'Use your tax records to review the income amounts entered for your household.'
  };
}
