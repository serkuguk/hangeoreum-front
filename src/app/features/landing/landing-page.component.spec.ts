import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {provideTranslateService} from '@ngx-translate/core';
import {LandingPageComponent} from './landing-page.component';

describe('LandingPageComponent demo question', () => {
  let component: LandingPageComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingPageComponent],
      providers: [provideRouter([]), provideTranslateService({lang: 'ru', fallbackLang: 'ru'})],
    }).compileComponents();

    const fixture = TestBed.createComponent(LandingPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const right = () => component.demoOptions.find(o => o.correct)!;
  const wrong = () => component.demoOptions.find(o => !o.correct)!;

  it('has exactly one correct option and nothing revealed before an answer', () => {
    expect(component.demoOptions.filter(o => o.correct)).toHaveLength(1);
    expect(component.answered()).toBe(false);
    expect(component.isRevealedRight(right())).toBe(false);
  });

  it('marks the wrong pick and reveals the right option', () => {
    component.pick(wrong());

    expect(component.answeredRight()).toBe(false);
    expect(component.isPickedWrong(wrong())).toBe(true);
    expect(component.isRevealedRight(right())).toBe(true);
  });

  it('locks the first answer', () => {
    component.pick(right());
    component.pick(wrong());

    expect(component.answeredRight()).toBe(true);
    expect(component.isPickedWrong(wrong())).toBe(false);
  });
});
