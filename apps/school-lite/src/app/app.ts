import { HttpLoaderComponent } from '../../../web/src/app/core/feedback/http-loader.component';
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HttpLoaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {

}

