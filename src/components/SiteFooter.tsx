import React from 'react';
import { BookOpen, Palette, ShieldCheck, Trophy } from 'lucide-react';

interface SiteFooterProps {
  onOpenGallery: () => void;
  onOpenLeaderboard: () => void;
  onOpenHowTo: () => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({
  onOpenGallery,
  onOpenLeaderboard,
  onOpenHowTo,
}) => {
  return (
    <footer className="site-footer no-print">
      <div className="site-footer__accent" />
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <img
            src="./assets/smes-logo.png"
            alt="桃園市龍潭區石門國民小學校徽"
            width={52}
            height={52}
            className="site-footer__logo"
          />
          <div>
            <strong className="site-footer__title">數學×活魚大作戰</strong>
            <p className="site-footer__tagline">
              石門國小「鱻魚特色學園」× 夜市撈金魚 3D 互動數學競技場
            </p>
          </div>
        </div>

        <ul className="site-footer__points">
          <li>
            <span className="fp-icon" aria-hidden="true">
              <Palette size={18} />
            </span>
            <div>
              <strong>AI 三視圖 × Blender 3D</strong>
              <small>OpenAI ImageGen 設計稿搭配 Blender 5.3 與 Three.js 即時渲染</small>
            </div>
          </li>
          <li>
            <span className="fp-icon" aria-hidden="true">
              <BookOpen size={18} />
            </span>
            <div>
              <strong>國小全齡彈性題庫</strong>
              <small>支援加減乘除、指定乘法表與簡易方程，賽後即時學習診斷</small>
            </div>
          </li>
          <li>
            <span className="fp-icon" aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            <div>
              <strong>公開排行自動去識別化</strong>
              <small>排行榜姓名於資料寫入前即遮罩處理，保護師生隱私安全</small>
            </div>
          </li>
        </ul>

        <nav className="site-footer__links" aria-label="快速連結">
          <button type="button" className="footer-pill" onClick={onOpenHowTo}>
            <BookOpen size={15} />
            遊戲與教學玩法
          </button>
          <button type="button" className="footer-pill" onClick={onOpenGallery}>
            <Palette size={15} />
            角色三視圖與道具圖鑑
          </button>
          <button type="button" className="footer-pill" onClick={onOpenLeaderboard}>
            <Trophy size={15} />
            石門夜市英雄榜
          </button>
        </nav>
      </div>

      <div className="site-footer__bottom">
        <p className="site-credit">
          Made with{' '}
          <span className="site-credit__heart" aria-label="愛心">
            ❤️
          </span>{' '}
          by{' '}
          <a
            href="https://cagoooo.github.io/Akai/"
            target="_blank"
            rel="noopener noreferrer"
            className="site-credit__author"
          >
            阿凱老師
          </a>
          <span className="footer-school">
            <span className="footer-dot" aria-hidden="true">
              ・
            </span>
            桃園市龍潭區石門國民小學
          </span>
        </p>
        <p className="version-tag">v1.5.2</p>
      </div>
    </footer>
  );
};
