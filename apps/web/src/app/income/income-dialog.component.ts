import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { IncomeEntry, IncomeGroup, IncomeValues, requestError } from './income-api.service';

export interface IncomeDialogConfig {
  title: string;
  person?: string;
  ownerId?: string;
  ownerOptions?: Pick<IncomeGroup, 'ownerId' | 'name'>[];
  businessDate?: string;
  hasBenefitDates?: boolean;
  hasEmployerName?: boolean;
  entry?: IncomeEntry;
  notice?: string;
  save?: (values: Omit<IncomeValues, 'dateAdded'>) => Observable<IncomeEntry>;
  remove?: () => Observable<void>;
}

@Component({
  selector: 'app-income-dialog',
  templateUrl: './income-dialog.component.html'
})
export class IncomeDialogComponent implements OnInit, AfterViewInit {
  @Input() config!: IncomeDialogConfig;
  @Output() dismissed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<IncomeEntry>();
  @Output() removed = new EventEmitter<void>();
  @ViewChild('dialog', { static: true }) dialog!: ElementRef<HTMLDialogElement>;

  readonly form = new FormGroup({
    ownerId: new FormControl('', { nonNullable: true }),
    employerName: new FormControl('', { nonNullable: true }),
    amount: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^\d+(\.\d+)?$/)] }),
    startDate: new FormControl('', { nonNullable: true }),
    endDate: new FormControl('', { nonNullable: true })
  });
  pending = false;
  error = '';
  fields: Partial<IncomeValues> = {};

  get startField() {
    return this.config.hasBenefitDates ? 'benefitStartDate' : 'startDate';
  }

  get endField() {
    return this.config.hasBenefitDates ? 'benefitEndDate' : 'endDate';
  }

  ngOnInit() {
    this.form.setValue({
      ownerId: this.config.ownerId ?? '',
      employerName: this.config.entry?.employerName ?? '',
      amount: this.config.entry?.amount ?? '',
      startDate: this.config.entry?.[this.startField] ?? '',
      endDate: this.config.entry?.[this.endField] ?? ''
    });
  }

  ngAfterViewInit() {
    this.dialog.nativeElement.showModal();
  }

  cancel(event?: Event) {
    event?.preventDefault();
    if (this.pending) return;
    this.dialog.nativeElement.close();
    this.dismissed.emit();
  }

  clearError(field: keyof IncomeValues) {
    delete this.fields[field];
    if (field === this.startField) delete this.fields[this.endField];
    this.error = '';
  }

  submit() {
    if (this.pending) return;
    this.error = '';
    this.fields = {};
    if (this.config.remove) {
      this.pending = true;
      this.config.remove().subscribe({
        next: () => this.removed.emit(),
        error: error => this.onError(error)
      });
      return;
    }
    if (!this.config.save) return;
    const { amount, startDate, endDate, employerName, ownerId } = this.form.getRawValue();
    const values: Omit<IncomeValues, 'dateAdded'> = { amount };
    if (this.config.ownerOptions) {
      if (this.config.ownerOptions.some(member => member.ownerId === ownerId)) {
        values.ownerId = ownerId;
      } else {
        this.fields.ownerId = 'Select an income owner.';
      }
    }
    if (this.config.hasEmployerName && (employerName.trim() || this.config.entry?.employerName)) {
      values.employerName = employerName.trim();
    }
    if (this.form.controls.amount.invalid || !/[1-9]/.test(amount)) {
      this.fields.amount = 'Enter an amount greater than zero.';
    }
    values[this.startField] = startDate;
    values[this.endField] = endDate;
    if (!startDate) {
      this.fields[this.startField] = 'Enter a start date.';
    } else if (this.config.businessDate && startDate < this.config.businessDate) {
      this.fields[this.startField] = 'Choose today or a future date.';
    }
    if (!endDate) {
      this.fields[this.endField] = 'Enter an end date.';
    } else if (startDate && endDate <= startDate) {
      this.fields[this.endField] = 'Choose a date after the start date.';
    }
    if (Object.keys(this.fields).length) return;
    this.pending = true;
    this.config.save(values).subscribe({
      next: entry => {
        this.dialog.nativeElement.close();
        this.saved.emit(entry);
      },
      error: error => this.onError(error)
    });
  }

  private onError(error: unknown) {
    const result = requestError(error);
    this.pending = false;
    this.error = result.message;
    this.fields = result.fields ?? {};
  }
}
