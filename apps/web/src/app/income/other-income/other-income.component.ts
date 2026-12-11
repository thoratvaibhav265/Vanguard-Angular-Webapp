import { Component, Input } from '@angular/core';
import { Actor } from '../income-api.service';

@Component({
  selector: 'app-other-income',
  templateUrl: './other-income.component.html',
  styleUrls: ['./other-income.component.css']
})
export class OtherIncomeComponent {
  @Input() actor!: Actor;
}
