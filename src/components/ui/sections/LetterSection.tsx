import { Heart } from 'lucide-react';

export function LetterSection() {
  return (
    <div className="section-content section-content--narrow">
      <div className="section-eyebrow">
        <Heart size={14} />
        <span>Love Letter</span>
      </div>
      <h2 className="section-title">Письмо сквозь время</h2>
      <div className="letter-paper">
        <p>
          Среди миллиардов звёзд на небе есть созвездие, которое принадлежит только нам. Каждый
          момент, каждая улыбка и каждый закат у океана становятся новой звездой в нашей маленькой
          вселенной.
        </p>
        <p>
          Наведи на любую сияющую звезду на небе — и она напомнит, с чего всё начиналось и как
          красиво продолжается наша история.
        </p>
        <span className="letter-signature">С любовью, навсегда ❤️</span>
      </div>
    </div>
  );
}
