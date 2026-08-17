import express, { Request, Response } from 'express';


// export default function home(req: Request, res: Response) {
//      res.send('Hello, World!!!!');
// }

export default function home(req: any, res: Response) {
     res.send(`
          <html>
               <head>
                    <title>Welcome</title>
                    <style>
                         body {
                              font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                              background: linear-gradient(to bottom, #6a11cb, #2575fc);
                              color: white;
                              height: 100vh;
                              margin: 0;
                              display: flex;
                              justify-content: center;
                              flex-direction: column;
                              align-items: center;
                              text-align: center;
                              animation: gradient 5s ease infinite;
                         }
                         @keyframes gradient {
                              0% { background-position: 0% 50%; }
                              50% { background-position: 100% 50%; }
                              100% { background-position: 0% 50%; }
                         }
                         h1 {
                              font-size: 4vw;
                              margin: 0;
                              animation: fadeIn 2s ease-in-out;
                         }
                         div {
                              animation: fadeIn 3s ease-in-out;
                         }
                         span {
                              font-size: 1.5vw;
                              display: block;
                              margin-top: 1rem;
                         }
                         p {
                              font-size: 1.2vw;
                              margin-top: 0.5rem;
                         }
                         @keyframes fadeIn {
                              from { opacity: 0; }
                              to { opacity: 1; }
                         }
                         .quote {
                              font-size: 1.2vw;
                              margin-top: 1rem;
                              font-style: italic;
                         }
                    </style>
               </head>
               <body>
                    <h1>👋 Hello, We Are Pro Sync Team</h1>
                    <div>
                         <span>We Welcome You</span>
                         <p>Use efficiently to schedule your task and build your team</p>
                         <p class="quote">"The best way to get started is to quit talking and begin doing." - Walt Disney</p>
                         <p class="quote">"The pessimist sees difficulty in every opportunity. The optimist sees opportunity in every difficulty." - Winston Churchill</p>
                         <p class="quote">"Don't let yesterday take up too much of today." - Will Rogers</p>
                    </div>
               </body>
               <script>
                    document.getElementsByTagName("h1")[0].style.fontSize = "3vw";
               </script>
          </html>
     `);
}
