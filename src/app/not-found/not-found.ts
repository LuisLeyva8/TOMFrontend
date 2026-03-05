import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
    selector: 'app-not-found',
    templateUrl: './not-found.html',
    standalone: false
})
export class NotFoundComponent {
    constructor(private router: Router) { }

    goHome() {
        if (localStorage.getItem('jwt_token')) {
            const role = localStorage.getItem('user_role');
            if (role === 'admin' || role === '1') {
                this.router.navigate(['/admin/dashboard']);
            } else if (role === 'mesero' || role === '2') {
                this.router.navigate(['/mesero']);
            } else {
                this.router.navigate(['/']);
            }
        } else {
            this.router.navigate(['/login']);
        }
    }
}
