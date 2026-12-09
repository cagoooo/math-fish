import React from 'react';
import { BookOpen, X } from 'lucide-react';

interface HowToPlayModalProps {
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="遊戲與教學玩法說明">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <span className="badge badge--gold">
              <BookOpen size={14} /> 課堂與操作說明
            </span>
            <h2>怎麼玩《數學×活魚大作戰》？</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="關閉說明">
            <X size={20} />
          </button>
        </div>

        <div className="howto-grid">
          <div className="howto-item">
            <h3>🎯 1. 看算式、撈對魚</h3>
            <p>
              看上方紅燈籠招牌的數學算式，移動 3D 紙網撈起頭上標著<strong>正確答案</strong>的金魚！
              連續答對會啟動連擊倍率（最高 ×2.5），閃耀金光的<strong>石門黃金活魚</strong>不一定是答案，算對再撈才享雙倍分！
            </p>
          </div>
          <div className="howto-item">
            <h3>🩹 2. 小心紙網別破啦</h3>
            <p>
              撈到錯誤數字會扣 1 格紙網耐力並中斷連擊；耐力歸零時老闆會花 1.5 秒幫你換新紙網（不會直接淘汰，放心繼續算！）。
              池裡會隨機游出發光的<strong>道具魚</strong>，共 9 種：補紙網、冰凍魚群、加時 6 秒、10 秒雙倍得分、護盾、掃走錯誤答案魚、浪花暴衝、招財紅包，還有開了才知道的神秘福袋。游法每次都不一樣，也不會一直待著，看到就快撈！
            </p>
          </div>
          <div className="howto-item">
            <h3>😄 角色會有表情</h3>
            <p>
              你的角色會跟著戰況做出反應：撈對會跳起來歡呼、連擊會跳舞、撈到黃金魚會轉圈圈；撈錯會搖頭、紙網破了會垂頭喪氣，還會跳出小對話框。
              對手得分、最後 10 秒衝刺時，他們也會有不同的反應。在大廳點一下 3D 角色，還能跟他打招呼！
            </p>
          </div>
          <div className="howto-item">
            <h3>🎮 3. 教室大觸屏雙池與平板操控</h3>
            <ul>
              <li><strong>單人挑戰 AI</strong>：滑鼠點魚、觸控點魚，或鍵盤 <code>WASD</code>／方向鍵＋空白鍵。AI 對手會在角落🤔心算，想好才出手。</li>
              <li><strong>雙人雙池對戰</strong>：大觸屏自動分成<strong>左池 P1／右池 P2 兩座獨立魚池</strong>，支援多點觸控同時點魚零撞手（鍵盤：P1 <code>WASD+空白鍵</code>、P2 <code>方向鍵+Enter</code>）。每達 4 連擊還會送對手 4 秒「🌊 夜市浪花加速」！</li>
              <li><strong>平板平放面對面</strong>：直拿平板／手機自動變上下雙池，點中央「🔄 面對面」即可翻轉上方 P2 畫面 180°。</li>
            </ul>
          </div>
          <div className="howto-item">
            <h3>👩‍🏫 4. 給老師的課堂應用小撇步</h3>
            <p>
              可在大廳針對單元進度勾選「7、8 的乘法表」或「方框 □／代數 x 簡易方程」。
              對戰結束後的「學習診斷卡」會指出學生最容易錯的題型，點一下就能針對弱點再戰一局！
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
