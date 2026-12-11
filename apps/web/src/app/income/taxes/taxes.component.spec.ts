import { ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { IncomeDialogComponent } from '../income-dialog.component';
import { TaxesComponent } from './taxes.component';

describe('TaxesComponent', () => {
  it('opens the shared notice with only a Close action and dismisses it', async () => {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [TaxesComponent, IncomeDialogComponent]
    }).compileComponents();
    const fixture = TestBed.createComponent(TaxesComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector('section button')!.dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();

    const dialog = host.querySelector('dialog[open]')!;
    expect(dialog.querySelector('p')?.textContent?.trim()).toBe(fixture.componentInstance.taxNotice.notice);
    const buttons = Array.from(dialog.querySelectorAll('button'));
    expect(buttons.map(button => button.textContent?.trim())).toEqual(['Close']);
    buttons[0].click();
    fixture.detectChanges();
    expect(host.querySelector('dialog')).toBeNull();
  });
});
