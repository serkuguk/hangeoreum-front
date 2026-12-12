import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {Router, provideRouter} from '@angular/router';
import {jest} from '@jest/globals';
import {of, throwError} from 'rxjs';
import {LessonExerciseKind} from '@features/learning/domain/entities/exercise.entity';
import {LessonFacade} from '@features/learning/application/facades/lesson.facade';
import {LessonPageComponent} from './lesson-page.component';

describe('LessonPageComponent exit', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(inProgress: boolean) {
    const facade = {
      loading: signal(false), error: signal<string | null>(null), result: signal<unknown>(null),
      current: signal({kind: LessonExerciseKind.ListenChoice}), feedback: signal<{correct: boolean} | null>(null),
      finishing: signal(false), start: jest.fn(), inProgress, saveError: signal(false), restartRequired: signal(false),
      reportProblem: jest.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      imports: [LessonPageComponent],
      providers: [provideRouter([]), {provide: LessonFacade, useValue: facade}],
    });
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const confirmSpy = jest.spyOn(window, 'confirm');
    const fixture = TestBed.createComponent(LessonPageComponent);
    fixture.componentRef.setInput('id', 'lesson-1');
    return {component: fixture.componentInstance, facade, navigate, confirmSpy};
  }

  it('listens during listening exercises and preserves answer feedback and retry poses', () => {
    const {component, facade} = setup(false);
    expect(component.loopyAnimation()).toBe('listen');
    facade.feedback.set({correct: true});
    expect(component.loopyAnimation()).toBe('happy');
    facade.feedback.set({correct: false});
    expect(component.loopyAnimation()).toBe('sad');
    facade.feedback.set(null);
    expect(component.loopyAnimation()).toBe('listen');
    facade.current.set({kind: LessonExerciseKind.Choice});
    expect(component.loopyAnimation()).toBe('think');
    facade.result.set({});
    expect(component.loopyAnimation()).toBe('celebrate');
  });

  it('opens the dialog instead of navigating while a lesson is in progress', () => {
    const {component, navigate, confirmSpy} = setup(true);
    component.exit();
    expect(component.exitConfirmOpen()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('navigates to the map after the dialog is confirmed', () => {
    const {component, navigate} = setup(true);
    component.exit();
    component.confirmExit();
    expect(component.exitConfirmOpen()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/learn']);
  });

  it('navigates directly when nothing is in progress', () => {
    const {component, navigate} = setup(false);
    component.exit();
    expect(component.exitConfirmOpen()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/learn']);
  });

  it('keeps the completion message and action in sync with the required recovery', () => {
    const {component, facade} = setup(false);
    expect(component.saveErrorView()).toBeNull();

    facade.saveError.set(true);
    expect(component.saveErrorView()).toEqual({messageKey: 'learning.lesson.saveError', actionKey: 'common.retry'});

    facade.restartRequired.set(true);
    expect(component.saveErrorView()).toEqual({messageKey: 'learning.lesson.answersUnavailable', actionKey: 'learning.lesson.restart'});

    facade.saveError.set(false);
    expect(component.saveErrorView()).toBeNull();
  });

  it('sends a trimmed problem report, keeps the text on failure and confirms on success', () => {
    const {component, facade} = setup(true);
    component.openReport();
    expect(component.canSendReport()).toBe(false);
    component.reportText.set('  wrong answer key  ');
    facade.reportProblem.mockReturnValueOnce(throwError(() => new Error('500')));
    component.sendReport();
    expect(component.reportError()).toBe(true);
    expect(component.reportText()).toBe('  wrong answer key  ');
    component.sendReport();
    expect(facade.reportProblem).toHaveBeenLastCalledWith('wrong answer key');
    expect(component.reportSent()).toBe(true);
    expect(component.reportSending()).toBe(false);
  });
});
