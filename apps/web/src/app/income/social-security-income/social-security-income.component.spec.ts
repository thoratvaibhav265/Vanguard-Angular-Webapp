import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Actor } from '../income-api.service';
import { SocialSecurityIncomeComponent } from './social-security-income.component';

@Component({ selector: 'app-income-section', template: '' })
class IncomeSectionStub {
  @Input() actor!: Actor;
  @Input() resource!: string;
  @Input() title!: string;
}

describe('SocialSecurityIncomeComponent', () => {
  it('passes the actor and Social Security Income resource to the shared section', async () => {
    await TestBed.configureTestingModule({
      declarations: [SocialSecurityIncomeComponent, IncomeSectionStub]
    }).compileComponents();
    const fixture = TestBed.createComponent(SocialSecurityIncomeComponent);
    fixture.componentRef.setInput('actor', 'spouse');
    fixture.detectChanges();
    const section = fixture.debugElement.query(By.directive(IncomeSectionStub)).componentInstance as IncomeSectionStub;
    expect(section.actor).toBe('spouse');
    expect(section.resource).toBe('social-security-incomes');
    expect(section.title).toBe('Social Security Income');
  });
});
