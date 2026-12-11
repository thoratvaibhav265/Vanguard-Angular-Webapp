import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Actor } from '../income-api.service';
import { OtherIncomeComponent } from './other-income.component';

@Component({ selector: 'app-income-section', template: '' })
class IncomeSectionStub {
  @Input() actor!: Actor;
  @Input() resource!: string;
  @Input() title!: string;
}

describe('OtherIncomeComponent', () => {
  it('passes the actor and Other Income resource to the shared section', async () => {
    await TestBed.configureTestingModule({
      declarations: [OtherIncomeComponent, IncomeSectionStub]
    }).compileComponents();
    const fixture = TestBed.createComponent(OtherIncomeComponent);
    fixture.componentRef.setInput('actor', 'spouse');
    fixture.detectChanges();
    const section = fixture.debugElement.query(By.directive(IncomeSectionStub)).componentInstance as IncomeSectionStub;
    expect(section.actor).toBe('spouse');
    expect(section.resource).toBe('other-incomes');
    expect(section.title).toBe('Other Income');
  });
});
