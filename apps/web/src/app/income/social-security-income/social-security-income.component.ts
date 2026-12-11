import { Component, Input } from '@angular/core';
import { Actor } from '../income-api.service';

@Component({
  selector: 'app-social-security-income',
  templateUrl: './social-security-income.component.html',
  styleUrls: ['./social-security-income.component.css']
})
export class SocialSecurityIncomeComponent {
  @Input() actor!: Actor;
}
