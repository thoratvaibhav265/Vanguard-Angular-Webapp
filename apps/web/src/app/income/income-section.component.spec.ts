import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { IncomeApi, IncomeEntry } from './income-api.service';
import { IncomeDialogComponent } from './income-dialog.component';
import { IncomeSectionComponent } from './income-section.component';

describe('IncomeSectionComponent save feedback', () => {
  const entry: IncomeEntry = {
    id: 'test-income', ownerId: 'spouse', amount: '100', dateAdded: '2026-12-11',
    startDate: '2026-12-11', endDate: '2026-12-12', canEdit: true
  };
  let fixture: ComponentFixture<IncomeSectionComponent>;
  let reply: Subject<IncomeEntry>;
  let api: jasmine.SpyObj<IncomeApi>;
  let host: HTMLElement;

  beforeEach(async () => {
    reply = new Subject<IncomeEntry>();
    api = jasmine.createSpyObj<IncomeApi>('IncomeApi', ['load', 'create']);
    api.load.and.returnValue(of({
      businessDate: entry.dateAdded,
      groups: [
        { ownerId: 'investor', name: 'Alex', role: 'Investor', canAdd: true, entries: [] },
        { ownerId: 'spouse', name: 'Jordan', role: 'Spouse', canAdd: false, entries: [] }
      ]
    }));
    api.create.and.returnValue(reply);
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [IncomeSectionComponent, IncomeDialogComponent],
      providers: [{ provide: IncomeApi, useValue: api }]
    }).compileComponents();
    fixture = TestBed.createComponent(IncomeSectionComponent);
    fixture.componentRef.setInput('actor', 'investor');
    fixture.componentRef.setInput('resource', 'employment-incomes');
    fixture.componentRef.setInput('title', 'Employment Income');
    fixture.detectChanges();
    host = fixture.nativeElement;
    host.querySelector<HTMLButtonElement>('.add')!.click();
    fixture.detectChanges();
    const owner = host.querySelector<HTMLSelectElement>('select[formControlName="ownerId"]')!;
    expect(Array.from(owner.options, option => option.text)).toEqual(['Alex', 'Jordan']);
    expect(owner.value).toBe('investor');
    owner.value = 'spouse';
    owner.dispatchEvent(new Event('change'));
    for (const [field, value] of Object.entries({
      amount: entry.amount, startDate: entry.startDate!, endDate: entry.endDate!
    })) {
      const input = host.querySelector<HTMLInputElement>('input[formControlName="' + field + '"]')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    fixture.detectChanges();
  });

  it('shows the spinner until the saved entry arrives, then opens the confirmation', () => {
    expect(host.querySelector('input[formControlName="dateAdded"]')).toBeNull();
    expect(api.create).toHaveBeenCalledWith('investor', 'employment-incomes', {
      ownerId: 'spouse', amount: entry.amount, dateAdded: entry.dateAdded, startDate: entry.startDate, endDate: entry.endDate
    });
    expect(host.querySelector('.save-overlay')?.textContent).toContain('Saving income');
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBeTrue();
    expect(host.textContent).not.toContain('Saved successfully');

    reply.next(entry);
    reply.complete();
    fixture.detectChanges();

    expect(host.querySelector('.save-overlay')).toBeNull();
    expect(host.querySelector('tbody')?.textContent).toContain(entry.amount);
    expect(host.querySelector('tbody .member-name')?.textContent).toBe('Jordan');
    const confirmation = host.querySelector('dialog[open]')!;
    expect(confirmation.querySelector('h2')?.textContent).toBe('Saved successfully');
    confirmation.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(host.querySelector('dialog[open]')).toBeNull();
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it('clears the spinner and keeps the entered values when the save fails', () => {
    reply.error(new Error('Unavailable'));
    fixture.detectChanges();

    const dialog = host.querySelector('dialog[open]')!;
    expect(host.querySelector('.save-overlay')).toBeNull();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();
    expect(dialog.querySelector<HTMLInputElement>('input[formControlName="amount"]')?.value).toBe(entry.amount);
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBeFalse();
    expect(host.textContent).not.toContain('Saved successfully');
  });
});
