import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { PostCardComponent } from './post-card.component';

describe('PostCardComponent.segments', () => {
  let card: PostCardComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideRouter([])] });
    card = TestBed.createComponent(PostCardComponent).componentInstance;
  });

  it('reconoce hashtags con tildes y ñ', () => {
    expect(card.segments('Hoy #programación en #español.')).toEqual([
      { text: 'Hoy ', tag: false },
      { text: 'programación', tag: true },
      { text: ' en ', tag: false },
      { text: 'español', tag: true },
      { text: '.', tag: false }
    ]);
  });

  it('una almohadilla suelta es texto normal', () => {
    expect(card.segments('# hola')).toEqual([{ text: '# hola', tag: false }]);
  });
});
