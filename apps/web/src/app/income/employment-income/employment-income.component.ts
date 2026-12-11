import { Component, Input } from '@angular/core';
import { Actor } from '../income-api.service';

@Component({
  selector: 'app-employment-income',
  templateUrl: './employment-income.component.html',
  styleUrls: ['./employment-income.component.css']
})
export class EmploymentIncomeComponent {
  @Input() actor!: Actor;
}
