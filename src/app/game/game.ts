/* eslint-disable */
import { Component, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../core/services/api.service';
import { AuthService } from '../core/services/auth.service';

interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  type: string;
}

interface GameStateResponse {
  username: string;
  currentState: string;
  storyText: string;
  choices: { text: string; nextState: string }[];
  history: string[];
  inventory: string[];
  unlockedAchievements: string[];
  allAchievements: Achievement[];
  newlyUnlocked?: Achievement[];
}

@Component({
  selector: 'app-game',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6 animate-[fade-in_0.3s_ease]">
      <!-- Header with Title & Disclaimer -->
      <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center">
            <i class="bi bi-controller text-emerald-500 mr-2.5"></i>
            เกมผจญภัย & ความสำเร็จ SMLOT Quest
          </h1>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            สวมบทบาทเป็นผู้กล้าฝ่าฟันอันตรายเพื่อกอบกู้ผลึกแก้วอัญมณีอนันต์ และสะสมความสำเร็จระดับตำนาน
          </p>
        </div>
        
        <!-- User Badge & Reset -->
        <div class="flex items-center space-x-3 shrink-0">
          <div class="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 shadow-3xs flex items-center">
            <i class="bi bi-person-fill text-emerald-500 mr-1.5 text-sm"></i>
            ผู้เล่น: <span class="text-slate-950 dark:text-white ml-1 font-black">{{ username() }}</span>
          </div>
          
          <button 
            (click)="resetGame()"
            class="p-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl transition-all font-semibold text-xs flex items-center justify-center cursor-pointer relative group"
            aria-label="Reset Game"
          >
            <i class="bi bi-arrow-counterclockwise text-base mr-1.5"></i>
            รีเซ็ตผจญภัย
            
            <!-- Tooltip -->
            <div class="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-950 text-white text-[10px] font-bold px-2 py-1 rounded shadow-md whitespace-nowrap z-50">
              ล้างความคืบหน้าการเล่นปัจจุบัน แต่ยังคงบันทึกความสำเร็จที่เคยปลดล็อกไว้
            </div>
          </button>
        </div>
      </div>

      <!-- Database Isolation Disclaimer -->
      <div class="bg-blue-50 dark:bg-slate-800/40 border border-blue-200 dark:border-slate-700 p-4 rounded-2xl flex items-start space-x-3 transition-colors duration-300">
        <i class="bi bi-shield-fill-check text-blue-600 dark:text-blue-400 text-xl shrink-0"></i>
        <div>
          <h4 class="text-xs font-bold text-blue-900 dark:text-blue-300">ข้อบังคับความมั่นคงของข้อมูลระบบ SMLOT</h4>
          <p class="text-[11px] text-blue-800 dark:text-blue-400 mt-0.5 leading-relaxed">
            หมายเหตุระบบ: ในระบบรุ่นเวอร์ชันใช้งานจริง (Production) ข้อมูลเกมและการสะสมความสำเร็จจะถูกแยกฐานข้อมูล (Database Isolation) ออกจากกันอย่างเด็ดขาดสำหรับผู้ใช้แต่ละท่าน เพื่อป้องกันความปลอดภัยและคุ้มครองข้อมูลส่วนบุคคลตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคลอย่างสูงสุด
          </p>
        </div>
      </div>

      <!-- Grid Layout -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <!-- Left Column: Adventure Terminal -->
        <div class="lg:col-span-2 flex flex-col space-y-4">
          
          <!-- Current Scene Card -->
          <div class="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col transition-colors duration-300">
            <!-- Terminal Header -->
            <div class="px-5 py-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
              <span class="text-xs font-black text-slate-700 dark:text-slate-300 tracking-wider uppercase flex items-center">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 mr-2 animate-pulse"></span>
                หน้าต่างประมวลผลเนื้อเรื่อง (SCENE: {{ currentState() }})
              </span>
              <span class="text-[10px] font-bold text-slate-400 dark:text-slate-500">SMLOT ENGINE v2.1</span>
            </div>

            <!-- Story Body -->
            <div class="p-6 sm:p-8 flex-1 min-h-[180px] flex flex-col justify-between">
              <div class="prose prose-slate dark:prose-invert max-w-none">
                <p class="text-base sm:text-lg text-slate-800 dark:text-slate-200 leading-relaxed font-medium">
                  {{ storyText() }}
                </p>
              </div>

              <!-- Choice Options (Real-time update) -->
              <div class="mt-8 space-y-3">
                <div class="text-[11px] font-bold text-slate-400 dark:text-slate-500 tracking-wider uppercase mb-1">
                  กรุณาตัดสินใจเลือกการดำเนินการเพื่อตอบสนอง:
                </div>
                
                @if (choices().length > 0) {
                  <div class="grid grid-cols-1 gap-3">
                    @for (choice of choices(); track choice.nextState) {
                      <button 
                        (click)="selectChoice(choice)"
                        [disabled]="isLoading()"
                        class="w-full text-left p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 bg-slate-50/50 dark:bg-slate-900/30 hover:bg-slate-50 dark:hover:bg-slate-900 text-sm font-semibold text-slate-900 dark:text-white transition-all cursor-pointer flex items-center justify-between group disabled:opacity-50"
                      >
                        <span class="flex items-center">
                          <span class="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/30 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 flex items-center justify-center mr-3 text-xs font-bold transition-all">
                            {{ $index + 1 }}
                          </span>
                          {{ choice.text }}
                        </span>
                        <i class="bi bi-arrow-right-short text-slate-400 group-hover:text-emerald-500 text-xl transition-transform group-hover:translate-x-1"></i>
                      </button>
                    }
                  </div>
                } @else {
                  <div class="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-xl text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                    การเดินทางสิ้นสุดลงแล้ว กรุณากดเริ่มต้นใหม่หรือรีเซ็ต
                  </div>
                }
              </div>
            </div>
          </div>

          <!-- Log History (Collapsible / Scrollable console) -->
          <div class="bg-slate-900 text-slate-300 rounded-2xl border border-slate-800 p-5 font-mono text-xs flex flex-col justify-between max-h-[220px]">
            <div class="flex items-center justify-between border-b border-slate-800 pb-2 mb-3">
              <span class="text-[10px] font-bold text-slate-500 uppercase flex items-center">
                <i class="bi bi-terminal mr-1.5"></i>
                บันทึกการเดินทางประวัติศาสตร์ (JOURNAL LOG)
              </span>
              <button 
                (click)="clearHistoryUI()"
                class="text-[9px] hover:text-white border border-slate-800 hover:border-slate-700 bg-slate-950 px-2 py-0.5 rounded cursor-pointer transition-all"
              >
                ล้างข้อมูลบันทึกหน้าจอ
              </button>
            </div>
            
            <div class="overflow-y-auto space-y-2 flex-1 scrollbar-thin scrollbar-thumb-slate-800 pr-1 max-h-[130px]">
              @for (log of history(); track $index) {
                <div class="flex items-start space-x-2">
                  <span class="text-slate-600 select-none">[{{ $index + 1 }}]</span>
                  <p class="leading-relaxed whitespace-normal break-words" [class.text-emerald-400]="log.startsWith('เลือก:')" [class.text-amber-400]="log.startsWith('เริ่ม')">
                    {{ log }}
                  </p>
                </div>
              }
            </div>
          </div>

        </div>

        <!-- Right Column: Achievements & Inventory -->
        <div class="space-y-6">
          
          <!-- Inventory Box -->
          <div class="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm transition-colors duration-300">
            <h3 class="text-xs font-black text-slate-400 dark:text-slate-500 tracking-wider uppercase mb-3 flex items-center justify-between">
              <span>กระเป๋าสัมภาระติดตัว (INVENTORY)</span>
              <span class="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full font-bold">
                {{ inventory().length }} / 3 ชิ้น
              </span>
            </h3>
            
            <div class="space-y-2">
              @for (item of inventory(); track item) {
                <div class="p-3 bg-slate-50 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-700/60 rounded-xl flex items-center space-x-3 group relative cursor-help">
                  <div class="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-100 dark:border-emerald-900/30">
                    <i [class]="getItemIcon(item)" class="text-sm"></i>
                  </div>
                  <div>
                    <p class="text-xs font-bold text-slate-900 dark:text-white">{{ item }}</p>
                    <p class="text-[10px] text-slate-500 dark:text-slate-400">ไอเท็มภารกิจสำรวจเส้นทาง SMLOT</p>
                  </div>

                  <!-- Tooltip -->
                  <div class="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-950 text-white text-[10px] font-bold px-2 py-1.5 rounded shadow-lg whitespace-nowrap z-50">
                    {{ getItemDescription(item) }}
                  </div>
                </div>
              } @empty {
                <div class="p-6 text-center text-slate-400 dark:text-slate-500 text-xs border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  กระเป๋าของคุณว่างเปล่าในขณะนี้
                </div>
              }
            </div>
          </div>

          <!-- Achievements Board -->
          <div class="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm transition-colors duration-300">
            <div class="flex items-center justify-between mb-4 border-b border-slate-100 dark:border-slate-700 pb-3">
              <h3 class="text-xs font-black text-slate-400 dark:text-slate-500 tracking-wider uppercase flex items-center">
                <i class="bi bi-award-fill text-amber-500 mr-1.5 text-sm"></i>
                ตารางเกียรติยศความสำเร็จ
              </h3>
              <span class="text-xs font-extrabold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/20 px-2.5 py-0.5 rounded-full font-mono">
                {{ unlockedAchievements().length }} / {{ allAchievements().length }} ปลดล็อก
              </span>
            </div>

            <!-- Success Alert (toast style) -->
            @if (showUnlockNotification()) {
              <div class="mb-4 p-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-xl animate-[fade-in_0.3s_ease] flex items-start space-x-3">
                <div class="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <i class="bi bi-trophy-fill text-sm"></i>
                </div>
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-bold text-emerald-900 dark:text-emerald-300">ความสำเร็จล่าสุดถูกปลดล็อก!</p>
                  <p class="text-[11px] text-emerald-800 dark:text-emerald-400 font-medium mt-0.5">
                    คุณได้รับเกียรติยศประวัติศาสตร์แล้ว
                  </p>
                </div>
              </div>
            }

            <!-- Achievements List -->
            <div class="space-y-3">
              @for (ach of allAchievements(); track ach.id) {
                <div 
                  class="p-3.5 rounded-xl border transition-all flex items-start space-x-3 group relative cursor-help"
                  [class]="isUnlocked(ach.id) 
                    ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/20 shadow-2xs' 
                    : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/10 opacity-60'"
                >
                  <!-- Achievement Icon -->
                  <div 
                    class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors"
                    [class]="isUnlocked(ach.id)
                      ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-500 dark:text-amber-400'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'"
                  >
                    <i [class]="'bi ' + ach.icon" class="text-lg"></i>
                  </div>

                  <!-- Achievement Details -->
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between gap-1">
                      <p class="text-xs font-bold truncate" [class]="isUnlocked(ach.id) ? 'text-slate-900 dark:text-white' : 'text-slate-400 dark:text-slate-500'">
                        {{ ach.title }}
                      </p>
                      <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md shrink-0" 
                        [class]="isUnlocked(ach.id)
                          ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'"
                      >
                        {{ ach.type }}
                      </span>
                    </div>
                    <p class="text-[10px] mt-1 leading-relaxed" [class]="isUnlocked(ach.id) ? 'text-slate-600 dark:text-slate-400' : 'text-slate-400 dark:text-slate-500'">
                      {{ ach.description }}
                    </p>
                  </div>

                  <!-- Tooltip -->
                  <div class="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-950 text-white text-[10px] font-bold px-2 py-1.5 rounded shadow-lg whitespace-nowrap z-50">
                    สถานะ: {{ isUnlocked(ach.id) ? 'ปลดล็อกเรียบร้อยแล้ว' : 'ยังไม่ปลดล็อก (ค้นหาตามเงื่อนไข)' }}
                  </div>
                </div>
              }
            </div>

          </div>

        </div>

      </div>

    </div>
  `,
  styles: []
})
export class GameComponent implements OnInit {
  private api = inject(ApiService);
  
  username = signal<string>('นักเดินทาง');
  currentState = signal<string>('START');
  storyText = signal<string>('');
  choices = signal<any[]>([]);
  history = signal<string[]>([]);
  inventory = signal<string[]>([]);
  unlockedAchievements = signal<string[]>([]);
  allAchievements = signal<Achievement[]>([]);
  
  isLoading = signal<boolean>(false);
  showUnlockNotification = signal<boolean>(false);

  ngOnInit() {
    this.loadGameState();
  }

  loadGameState() {
    this.isLoading.set(true);
    this.api.get<GameStateResponse>('game/state').subscribe({
      next: (res) => {
        this.updateStateFromResponse(res);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Error loading game state:', err);
        this.isLoading.set(false);
      }
    });
  }

  selectChoice(choice: { text: string; nextState: string }) {
    if (this.isLoading()) return;
    this.isLoading.set(true);
    
    this.api.post<GameStateResponse>('game/action', {
      nextState: choice.nextState,
      choiceText: choice.text
    }).subscribe({
      next: (res) => {
        // Look for newly unlocked achievements
        if (res.newlyUnlocked && res.newlyUnlocked.length > 0) {
          this.triggerUnlockAlert();
        }
        this.updateStateFromResponse(res);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Error executing action:', err);
        this.isLoading.set(false);
      }
    });
  }

  resetGame() {
    if (confirm('คุณต้องการรีเซ็ตการผจญภัยในปัจจุบันและกลับไปเริ่มต้นใหม่ใช่หรือไม่? (เกียรติยศความสำเร็จของคุณจะยังคงอยู่)')) {
      this.isLoading.set(true);
      this.api.post<GameStateResponse>('game/reset', {}).subscribe({
        next: (res) => {
          this.updateStateFromResponse(res);
          this.isLoading.set(false);
        },
        error: (err) => {
          console.error('Error resetting game:', err);
          this.isLoading.set(false);
        }
      });
    }
  }

  private updateStateFromResponse(res: GameStateResponse) {
    if (res.username) this.username.set(res.username);
    this.currentState.set(res.currentState);
    this.storyText.set(res.storyText);
    this.choices.set(res.choices || []);
    this.history.set(res.history || []);
    this.inventory.set(res.inventory || []);
    this.unlockedAchievements.set(res.unlockedAchievements || []);
    this.allAchievements.set(res.allAchievements || []);
  }

  isUnlocked(id: string): boolean {
    return this.unlockedAchievements().includes(id);
  }

  clearHistoryUI() {
    this.history.set(['ล้างบันทึกหน้าจอเมื่อสักครู่... ประวัติความคืบหน้าของเซสชันยังคงถูกบันทึกไว้อย่างปลอดภัยใน SMLOT']);
  }

  getItemIcon(item: string): string {
    if (item.includes('ขวด')) return 'bi-droplet-fill text-rose-500';
    if (item.includes('ดาบ')) return 'bi-shield-shaded text-amber-500';
    if (item.includes('มณี')) return 'bi-gem text-blue-500';
    return 'bi-box-seam';
  }

  getItemDescription(item: string): string {
    if (item.includes('ขวด')) return 'ยาฟื้นฟูสูตรโบราณของระบบ SMLOT ใช้เพื่อต่อเวลาและคืนชีวิตในระหว่างภารกิจ';
    if (item.includes('ดาบ')) return 'ดาบสลักตราสัญลักษณ์ SMLOT มีพลังสยบศัตรูและอุปสรรคและสลายหินได้ดี';
    if (item.includes('มณี')) return 'มณีสีฟ้าดารารุ่งโรจน์ สัญลักษณ์มิตรภาพอันยิ่งใหญ่ มีค่าประเมินมูลค่ามิได้';
    return 'ไอเท็มปริศนาที่พกมาระหว่างสำรวจดินแดน';
  }

  private triggerUnlockAlert() {
    this.showUnlockNotification.set(true);
    setTimeout(() => {
      this.showUnlockNotification.set(false);
    }, 5000);
  }
}
