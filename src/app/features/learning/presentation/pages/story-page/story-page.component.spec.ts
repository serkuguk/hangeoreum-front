import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {StoryFacade, StoryMode} from '@features/learning/application/facades/story.facade';
import {WordAdditionFacade} from '@features/vocabulary/public-api';
import {StoryPageComponent} from './story-page.component';

describe('StoryPageComponent tiger poses', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('reads or listens by mode while preserving completion and error feedback', () => {
    const facade = {completed: signal(false), completionError: signal<string | null>(null),
      mode: signal<StoryMode>(StoryMode.READ)};
    TestBed.configureTestingModule({providers: [provideRouter([]),
      {provide: StoryFacade, useValue: facade}, {provide: WordAdditionFacade, useValue: {}},
    ]});
    const component = TestBed.createComponent(StoryPageComponent).componentInstance;
    expect(component.loopyAnimation()).toBe('read');
    facade.mode.set(StoryMode.LISTEN);
    expect(component.loopyAnimation()).toBe('listen');
    facade.completionError.set('retry');
    expect(component.loopyAnimation()).toBe('sad');
    facade.completionError.set(null);
    expect(component.loopyAnimation()).toBe('listen');
    facade.completed.set(true);
    expect(component.loopyAnimation()).toBe('celebrate');
  });
});
