/* eslint-disable */
import { ChangeDetectionStrategy, Component, inject, signal, OnInit, OnDestroy, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../core/services/auth.service';
import { ApiService } from '../core/services/api.service';
import { ThemeService } from '../core/services/theme.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-slate-50 dark:bg-slate-900 dark:bg-slate-900 flex relative transition-colors duration-300">
      <!-- Backdrop for mobile -->
      @if (sidebarOpen()) {
        <button (click)="sidebarOpen.set(false)" class="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-30 md:hidden w-full h-full border-0 cursor-default" aria-label="Close sidebar"></button>
      }

      <!-- Sidebar -->
      <aside class="fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-300 flex flex-col transition-transform duration-300 md:static md:translate-x-0 border-r border-slate-800" 
             [class.translate-x-0]="sidebarOpen()" 
             [class.-translate-x-full]="!sidebarOpen()">
        <div class="h-16 flex items-center px-6 border-b border-slate-800 bg-slate-950/20">
          <div class="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center mr-3">
            <i class="bi bi-dice-5-fill text-lg"></i>
          </div>
          <span class="text-white font-bold tracking-wide text-lg">Lotto System</span>
        </div>
        
        <div class="flex-1 overflow-y-auto py-4 pr-3 pl-0 space-y-1">
          @for (item of menuItems; track item.path) {
            <a 
              [routerLink]="item.path" 
              routerLinkActive="bg-[#12283f] text-emerald-400 font-bold border-l-4 border-emerald-500 rounded-r-xl"
              [routerLinkActiveOptions]="{exact: item.path === '/dashboard'}"
              (click)="closeSidebarOnMobile()"
              class="flex items-center pl-5 pr-3 py-2.5 rounded-l-none rounded-r-xl hover:bg-slate-800 hover:text-white transition-all group text-slate-400"
              #rla="routerLinkActive"
            >
              <i [class]="item.icon" class="text-base mr-3 opacity-80 group-hover:opacity-100 transition-colors" [class.text-emerald-400]="rla.isActive"></i>
              <span class="font-medium text-sm">{{ item.label }}</span>
            </a>
          }
        </div>
        
        <div class="p-4 border-t border-slate-800 bg-slate-950/10">
          <div class="flex items-center px-2 py-2">
            <div class="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-white font-black mr-3 uppercase shadow-xs">
              {{ authService.currentUser()?.username?.charAt(0) || 'A' }}
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-bold text-white truncate">{{ authService.currentUser()?.username || 'Admin User' }}</p>
              <p class="text-[10px] text-slate-500 dark:text-slate-400 tracking-wider uppercase font-semibold mt-0.5">{{ authService.currentUser()?.role || 'Super Admin' }}</p>
            </div>
          </div>
          <button 
            (click)="logout()"
            class="mt-3 w-full flex items-center justify-start pl-3 pr-2 py-2.5 rounded-xl text-xs font-bold text-red-400 hover:bg-red-500/10 transition-colors border border-transparent cursor-pointer"
          >
            <i class="bi bi-box-arrow-left text-base mr-2.5 text-red-400"></i>
            ออกจากระบบ
          </button>
        </div>
      </aside>

      <!-- Main Content -->
      <main class="flex-1 flex flex-col min-w-0 overflow-hidden">
        <!-- Header -->
        <header class="h-16 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 dark:border-slate-700 flex items-center justify-between px-4 sm:px-6 z-10 transition-colors duration-300">
          <button 
            (click)="toggleSidebar()"
            class="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors flex items-center justify-center cursor-pointer"
            aria-label="Toggle Sidebar"
          >
            <i [class]="sidebarOpen() ? 'bi bi-indent text-xl' : 'bi bi-list text-xl'"></i>
          </button>
          
          <div class="flex items-center space-x-4">
            <!-- Theme Toggle -->
            <button 
              (click)="themeService.toggleTheme()"
              class="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors flex items-center justify-center cursor-pointer"
              aria-label="Toggle Dark Mode"
            >
              <i [class]="themeService.isDarkMode() ? 'bi bi-sun-fill text-amber-400 text-xl' : 'bi bi-moon-stars-fill text-indigo-500 text-xl'"></i>
            </button>

            <div class="hidden sm:flex items-center text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 dark:bg-slate-700 px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 dark:border-slate-600 shadow-2xs transition-colors duration-300">
              <i class="bi bi-wallet2 mr-2 text-emerald-600 dark:text-emerald-400 text-sm"></i>
              เครดิต: <span class="text-slate-950 dark:text-white ml-1 font-black">฿{{ (authService.currentUser()?.balance || 1500000) | number }}</span>
            </div>
            
            <div class="relative">
              <button 
                (click)="notificationsDropdownOpen.set(!notificationsDropdownOpen())"
                class="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors relative cursor-pointer flex items-center justify-center"
                aria-label="Toggle notifications dropdown"
              >
                <i class="bi bi-bell text-xl"></i>
                @if (unreadCount() > 0) {
                  <span class="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border border-white dark:border-slate-800 animate-pulse">
                    {{ unreadCount() }}
                  </span>
                }
              </button>

              <!-- Notifications Dropdown -->
              @if (notificationsDropdownOpen()) {
                <div class="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 dark:border-slate-700 rounded-2xl shadow-xl z-50 divide-y divide-slate-200 dark:divide-slate-700 animate-[fade-in_0.2s_ease] transition-colors duration-300">
                  <div class="p-4 flex items-center justify-between">
                    <h3 class="text-sm font-bold text-slate-900 dark:text-white">การแจ้งเตือนล่าสุด</h3>
                    @if (unreadCount() > 0) {
                      <button (click)="markAllAsRead()" class="text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 font-semibold cursor-pointer">
                        อ่านทั้งหมด
                      </button>
                    }
                  </div>
                  
                  <div class="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700">
                    @for (n of notifications(); track n.id) {
                      <div class="p-4 flex items-start space-x-3 hover:bg-slate-50 dark:hover:bg-slate-800 dark:bg-slate-900 dark:hover:bg-slate-700/50 transition-colors" [class.bg-slate-50 dark:bg-slate-900]="!n.read" [class.dark:bg-slate-700]="!n.read">
                        <div class="w-2 h-2 rounded-full mt-1.5 shrink-0" [class]="n.read ? 'bg-slate-300 dark:bg-slate-600' : 'bg-red-500'"></div>
                        <div class="flex-1 min-w-0">
                          <p class="text-xs font-bold text-slate-900 dark:text-white">{{ n.title }}</p>
                          <p class="text-xs text-slate-600 dark:text-slate-300 mt-0.5 whitespace-normal break-words">{{ n.message }}</p>
                          <p class="text-[10px] text-slate-400 dark:text-slate-500 dark:text-slate-400 mt-1">{{ n.time }}</p>
                        </div>
                      </div>
                    } @empty {
                      <div class="p-6 text-center text-slate-400 dark:text-slate-500 dark:text-slate-400 text-xs">
                        ยังไม่มีการแจ้งเตือนในระบบ
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        </header>

        <!-- Page Content -->
        <div class="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div class="max-w-7xl mx-auto">
            <router-outlet></router-outlet>
          </div>
        </div>
      </main>
    </div>
  `
})
export class LayoutComponent implements OnInit, OnDestroy {
  router = inject(Router);
  authService = inject(AuthService);
  api = inject(ApiService);
  themeService = inject(ThemeService);
  
  sidebarOpen = signal(false);
  notifications = signal<any[]>([]);
  unreadCount = computed(() => this.notifications().filter(n => !n.read).length);
  notificationsDropdownOpen = signal<boolean>(false);
  private pollInterval: any;

  constructor() {
    if (typeof window !== 'undefined') {
      this.sidebarOpen.set(window.innerWidth >= 768);
    }
  }

  ngOnInit() {
    this.loadNotifications();
    if (typeof window !== 'undefined') {
      this.pollInterval = setInterval(() => {
        this.loadNotifications();
      }, 5000);
    }
  }

  ngOnDestroy() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  loadNotifications() {
    this.api.get<any[]>('notifications').subscribe({
      next: (data) => this.notifications.set(data),
      error: (err) => console.error('Error fetching notifications:', err)
    });
  }

  markAllAsRead() {
    this.api.post<any>('notifications/read-all', {}).subscribe({
      next: () => {
        this.loadNotifications();
      }
    });
  }

  menuItems = [
    { path: '/dashboard', label: 'ภาพรวมระบบ', icon: 'bi bi-grid-fill' },
    { path: '/betting', label: 'ระบบรับแทง', icon: 'bi bi-pencil-square' },
    { path: '/lotteries', label: 'จัดการหวย & งวด', icon: 'bi bi-calendar3' },
    { path: '/users', label: 'การจัดการผู้ใช้งาน', icon: 'bi bi-people-fill' },
    { path: '/links', label: 'ลิงก์รับแทง', icon: 'bi bi-link-45deg' },
    { path: '/risk', label: 'ความเสี่ยง & เลขอั้น', icon: 'bi bi-shield-fill-exclamation' },
    { path: '/results', label: 'ผลรางวัล', icon: 'bi bi-trophy-fill' },
    { path: '/reports', label: 'รายงาน', icon: 'bi bi-file-earmark-text-fill' },
    { path: '/game', label: 'เกมผจญภัย SMLOT', icon: 'bi bi-controller' },
  ];

  toggleSidebar() {
    this.sidebarOpen.update(v => !v);
  }

  closeSidebarOnMobile() {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      this.sidebarOpen.set(false);
    }
  }

  logout() {
    this.authService.logout();
  }
}
