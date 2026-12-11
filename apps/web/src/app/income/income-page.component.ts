import { Component } from '@angular/core';
import { Actor } from './income-api.service';

@Component({
  selector: 'app-root',
  templateUrl: './income-page.component.html'
})
export class IncomePageComponent {
  actor: Actor = 'investor';
}
