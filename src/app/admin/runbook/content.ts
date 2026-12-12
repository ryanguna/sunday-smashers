/**
 * The match-day runbook, as data.
 *
 * Screenshots live in `public/runbook`. They were taken from the demo site, so
 * they show sample pairs and games to 15. When a screen changes, retake the
 * picture and update the step here.
 */

/** Plain text, or a marked run: `b` for a button or screen name, `c` for a web address. */
export type RunbookText = ReadonlyArray<string | { b: string } | { c: string }>

export interface RunbookStep {
  title: string
  text: RunbookText
  image?: { src: string; alt: string; width: number; height: number }
}

export interface RunbookFlow {
  id: string
  title: string
  /** Who does this job. */
  who: string
  intro: RunbookText | null
  steps: readonly RunbookStep[]
}

export const RUNBOOK_FLOWS: readonly RunbookFlow[] = [
  {
    "id": "morning",
    "title": "Morning: pick the plan",
    "who": "System admin, with the director",
    "intro": [
      "Do this before 11:30 am. The committee has chosen Plan B and the system is set to it. Check the card shows Plan B in green."
    ],
    "steps": [
      {
        "title": "Open Admin, Schedule",
        "text": [
          "Find the ",
          {
            "b": "Match day plan"
          },
          " card. Green means in use. It should already show Plan B in green, so do nothing. The picture shows the card before the switch. Only if it shows Plan A, press ",
          {
            "b": "Switch to Plan B"
          },
          "."
        ],
        "image": {
          "src": "/runbook/01-plan-card.png",
          "alt": "The Match day plan card with Plan A in use and a Switch to Plan B button",
          "width": 1464,
          "height": 408
        }
      },
      {
        "title": "Confirm, only if you had to switch",
        "text": [
          "Press ",
          {
            "b": "Yes, switch to Plan B"
          },
          ". The public schedule and the TV follow within about 30 seconds. You can switch back the same way."
        ],
        "image": {
          "src": "/runbook/02-plan-confirm.png",
          "alt": "The confirmation panel listing what changes",
          "width": 1464,
          "height": 648
        }
      },
      {
        "title": "Put up the right paper",
        "text": [
          "Use the paper set marked with the chosen plan. Put the other set away."
        ]
      }
    ]
  },
  {
    "id": "paper",
    "title": "Before the day: print",
    "who": "System admin",
    "intro": [
      "Print both plans. Every page is marked Plan A or Plan B."
    ],
    "steps": [
      {
        "title": "Open Admin, Court Sheets",
        "text": [
          "Choose ",
          {
            "b": "Plan A times"
          },
          " or ",
          {
            "b": "Plan B times"
          },
          ", choose what to print, then press ",
          {
            "b": "Print or save as PDF"
          },
          ". Repeat for the other plan."
        ],
        "image": {
          "src": "/runbook/03-court-sheets.png",
          "alt": "The Court sheets controls with Wall copies selected",
          "width": 1320,
          "height": 540
        }
      },
      {
        "title": "What to print for each plan",
        "text": [
          {
            "b": "Wall copies"
          },
          " for the courts and entrance. ",
          {
            "b": "Desk copies"
          },
          " for the front desk clipboard. ",
          {
            "b": "Result slips"
          },
          ", cut up, one pile per court in time order."
        ]
      },
      {
        "title": "Blank knockout slips",
        "text": [
          "Choose ",
          {
            "b": "Blank knockout slips"
          },
          " and print one page. It has 8 slips, 4 for each division, with the pairs left blank. The desk writes the pairs, court and time on each by hand once the bracket is known."
        ]
      },
      {
        "title": "Optional: a list by pair",
        "text": [
          "On the public ",
          {
            "b": "Schedule"
          },
          " page choose ",
          {
            "b": "By pair"
          },
          ", then ",
          {
            "b": "Print this view"
          },
          ". Players find their pair and read down."
        ],
        "image": {
          "src": "/runbook/16-by-pair.png",
          "alt": "The schedule By pair view with a Print this view button",
          "width": 1560,
          "height": 960
        }
      }
    ]
  },
  {
    "id": "umpire",
    "title": "At the court: umpire",
    "who": "Players on duty",
    "intro": [
      "The pair playing next on a court usually officiates the game before theirs."
    ],
    "steps": [
      {
        "title": "Fill in the slip",
        "text": [
          "Tick the winner. Write each pair’s final score in its box. No signature."
        ],
        "image": {
          "src": "/runbook/04-slip.png",
          "alt": "A result slip with a tick box and score box for each pair",
          "width": 623,
          "height": 318
        }
      },
      {
        "title": "Hand it over",
        "text": [
          "Give the slip to the floor marshal or drop it in the court’s tray. Do not walk it to the desk: you are probably playing next."
        ]
      }
    ]
  },
  {
    "id": "desk",
    "title": "Front desk: enter a result",
    "who": "Keyer and checker",
    "intro": [
      "Up to 6 slips arrive every round. Keep ",
      {
        "b": "Admin, Matches"
      },
      " open all day. It opens on the round still waiting for slips."
    ],
    "steps": [
      {
        "title": "Find the court's card",
        "text": [
          "The strip at the top shows every round: green is all in, amber is part done. Below it is one card per court for the round you are on. Match the court on the slip to the card."
        ],
        "image": {
          "src": "/runbook/05-desk.png",
          "alt": "The desk view with a strip of rounds and one card per court",
          "width": 1695,
          "height": 720
        }
      },
      {
        "title": "Type the scores and save",
        "text": [
          "Type each pair’s score into the two boxes. Check the line underneath names the right winner. Press ",
          {
            "b": "Save"
          },
          " or the Enter key. A save takes a few seconds. The card turns green and says Saved. You can start typing the next court’s card while it saves."
        ]
      },
      {
        "title": "Tick it off",
        "text": [
          "The checker writes the score on the desk copy, ticks ",
          {
            "b": "Done"
          },
          " and files the slip. A card with no score once the next round has started is flagged at the top as a missing slip."
        ]
      },
      {
        "title": "Hard stop scores, and scores the system refuses",
        "text": [
          "A score where nobody reached 21, such as 17 to 14, is a hard stop. The card says so and shows a ",
          {
            "b": "Hard stop"
          },
          " button. Check the slip shows the same score, then press it. The system still refuses a draw and any score that cannot happen, such as 22 to 20 with no deuce. For those, check the slip with the umpire."
        ]
      },
      {
        "title": "No-show, withdrawal or injury",
        "text": [
          "The director decides. Press ",
          {
            "b": "More"
          },
          " on the card. Choose ",
          {
            "b": "Forfeited"
          },
          " (late or no-show), ",
          {
            "b": "Walkover"
          },
          " (withdrew) or ",
          {
            "b": "Retired"
          },
          " (injury), then pick the pair."
        ],
        "image": {
          "src": "/runbook/09-result-forfeit.png",
          "alt": "The Forfeited option selected with a choice of which pair did not play",
          "width": 780,
          "height": 1071
        }
      },
      {
        "title": "Fix a wrong result",
        "text": [
          "Press ",
          {
            "b": "Correct"
          },
          " on the card. Change the score and save, or choose ",
          {
            "b": "Scheduled"
          },
          " to clear a result entered on the wrong match."
        ]
      }
    ]
  },
  {
    "id": "tv",
    "title": "Hall TV",
    "who": "Set once, then leave",
    "intro": [
      "No sign-in needed. It fetches new results about every 20 seconds and changes slide every 15 seconds. Nobody needs to touch it."
    ],
    "steps": [
      {
        "title": "Open /tv and go full screen",
        "text": [
          "The left side shows each court: the match on now and the next one. The right side rotates through slides. The top shows the round or stage that is on, and a progress bar. Pairs in the top 4 are shaded green."
        ],
        "image": {
          "src": "/runbook/14-tv.png",
          "alt": "The tournament board with courts on the left and standings on the right, the top four pairs in green",
          "width": 1920,
          "height": 1080
        }
      },
      {
        "title": "It follows results, not the clock",
        "text": [
          "A court moves to its next match only when the desk enters the result. If a slip is late, that court and the round name at the top stay on the old round. Keep results flowing and the TV stays right."
        ]
      },
      {
        "title": "The slides",
        "text": [
          {
            "b": "Standings"
          },
          " and ",
          {
            "b": "Sponsors"
          },
          " always show. ",
          {
            "b": "Latest results"
          },
          " and ",
          {
            "b": "Tournament records"
          },
          " join once results are in. ",
          {
            "b": "Knockout bracket"
          },
          " joins once a division has its first result. A slide with nothing to show is skipped. A meme slide follows the sponsors slide and shows one meme each time, working through the set in order. With all six, the loop takes 90 seconds. The sponsors' logos also stay along the bottom of the screen all day."
        ]
      },
      {
        "title": "During the round robin",
        "text": [
          "The top shows the earliest round that still has a match without a result. The bracket slide is a forecast, titled ",
          {
            "b": "Knockout if the round robin ended now"
          },
          ". It shows rank 1 v 4 and rank 2 v 3 from the table as it stands, and it changes as results come in."
        ]
      },
      {
        "title": "After the last round robin result",
        "text": [
          "The top says ",
          {
            "b": "Round robin complete"
          },
          " and the bracket slide moves to the front of the loop. The court panel says when the semi-finals start, until the 8 knockout matches are published and placed."
        ]
      },
      {
        "title": "During the knockout",
        "text": [
          "The top shows ",
          {
            "b": "Semi-finals"
          },
          ", then ",
          {
            "b": "Battle for 3rd"
          },
          ", then ",
          {
            "b": "Championship"
          },
          ". Only the courts still in use are listed, in larger text, and each names its match, for example Women's Doubles, Semi-final 1. The bracket shows court, time and scores, with winners in green. When a Championship result is entered, a gold Champions banner appears and a Final placings slide joins the loop. When both divisions have a champion that slide leads the loop and the top says ",
          {
            "b": "Tournament complete"
          },
          "."
        ],
        "image": {
          "src": "/runbook/15-tv-knockout.png",
          "alt": "The tournament board showing the knockout bracket, semi-finals feeding the Championship",
          "width": 1920,
          "height": 1080
        }
      },
      {
        "title": "Hold one slide",
        "text": [
          "Add a scene to the address to stop the rotation: ",
          {
            "c": "/tv?scene=sponsors"
          },
          ", ",
          {
            "c": "/tv?scene=knockout"
          },
          ", ",
          {
            "c": "/tv?scene=standings"
          },
          ", ",
          {
            "c": "/tv?scene=results"
          },
          ", ",
          {
            "c": "/tv?scene=records"
          },
          ", ",
          {
            "c": "/tv?scene=podium"
          },
          " or ",
          {
            "c": "/tv?scene=memes"
          },
          ". Use the sponsors one during a break and the podium one for the awarding. The memes one changes meme every 15 seconds. Open plain ",
          {
            "c": "/tv"
          },
          " to start the rotation again."
        ]
      }
    ]
  },
  {
    "id": "fix",
    "title": "Changes on the fly",
    "who": "System admin",
    "intro": null,
    "steps": [
      {
        "title": "Move one match",
        "text": [
          "In ",
          {
            "b": "Admin, Matches"
          },
          " press ",
          {
            "b": "Move"
          },
          " on the court card. Pick the new court and time. It warns you about clashes. Then tell the four players and write the change on the wall copy."
        ],
        "image": {
          "src": "/runbook/10-move.png",
          "alt": "The Move this match window with court and time slot choices",
          "width": 780,
          "height": 788
        }
      },
      {
        "title": "Change an official",
        "text": [
          "In ",
          {
            "b": "Admin, Duty Roster"
          },
          " press ",
          {
            "b": "Reassign"
          },
          " on the match. On the day, the marshal can simply grab a resting pair and fix the system later."
        ],
        "image": {
          "src": "/runbook/11-roster.png",
          "alt": "A duty roster card with a Reassign button",
          "width": 1515,
          "height": 405
        }
      },
      {
        "title": "Whole day running late",
        "text": [
          "Do not re-time anything. Keep playing rounds in order and announce the delay."
        ]
      }
    ]
  },
  {
    "id": "finals",
    "title": "After the last round: finals",
    "who": "System admin, with the director",
    "intro": [
      "All 110 results must be in first. Check the desk copies for blank rows. Knockout times follow the plan. On Plan B the semi-finals start at 3:45 pm."
    ],
    "steps": [
      {
        "title": "Publish the bracket",
        "text": [
          "Open ",
          {
            "b": "Admin, Draw"
          },
          ", knockout view. Check the top 4, then press ",
          {
            "b": "Publish bracket"
          },
          ", then ",
          {
            "b": "Publish the draw"
          },
          " to confirm. Switch division with the tabs at the top and do the same again."
        ],
        "image": {
          "src": "/runbook/12-knockout.png",
          "alt": "The knockout bracket page with its publish button",
          "width": 1515,
          "height": 645
        }
      },
      {
        "title": "Place all 8 knockout matches",
        "text": [
          "Open ",
          {
            "b": "Admin, Schedule"
          },
          " and press ",
          {
            "b": "Place 8 knockout matches"
          },
          ". Check the grid: semi-finals on Courts 1 to 4, then both Battle for 3rd games at the same time, Men’s on Court 1 and Women’s on Court 2, then the Women’s Championship and the Men’s Championship on Court 1. If the Battle for 3rd on Court 1 runs over, the marshal can start the Women’s Championship on any free court. On Plan B the semi-finals start at 3:45 pm, the Battle for 3rd at 4:00 pm, the Women’s Championship at 4:15 pm and the Men’s Championship at 4:45 pm, ending at 5:15 pm. Plan A is 30 minutes earlier throughout. Semi-finals and the Battle for 3rd are first to 21 with deuce: at 20-all a pair needs a two-point lead, and at 29-all the next point wins. The Championship is first to 30 with no deuce, and the pairs change ends at 15. Then press ",
          {
            "b": "Publish"
          },
          ", then ",
          {
            "b": "Publish schedule"
          },
          " to confirm. Place all 8 at once. The Battle for 3rd and Championship show placeholders such as Loser of M1 until the semi-finals are in."
        ]
      },
      {
        "title": "Fill in the blank slips",
        "text": [
          "Write the pairs, court and time on the 4 semi-final slips and hand them out. The director names an umpire for each knockout match, because the system has none rostered. Do the same for the other 4 slips once the semi-finals finish."
        ]
      },
      {
        "title": "Enter results as usual",
        "text": [
          "In ",
          {
            "b": "Admin, Matches"
          },
          " the desk view moves on to ",
          {
            "b": "Semi-finals"
          },
          " by itself. Once both semis in a division are saved, its Battle for 3rd and Championship pairs fill in on their own."
        ]
      },
      {
        "title": "Awards",
        "text": [
          "Open ",
          {
            "b": "Admin, Awards"
          },
          ". Press ",
          {
            "b": "Confirm all placings"
          },
          ", add any other awards, then press the Publish button for that division. Each division is confirmed and published by itself, so switch tab and do the other one too."
        ],
        "image": {
          "src": "/runbook/13-awards.png",
          "alt": "The Awards page with a Confirm all placings button",
          "width": 1515,
          "height": 645
        }
      }
    ]
  }
]

/** Problem, what to do, who does it. */
export const RUNBOOK_PROBLEMS: ReadonlyArray<readonly [string, string, string]> = [
  [
    "A practice run is finished and the test results need clearing",
    "In Admin, Schedule, open Practice reset at the bottom of the Match day plan card. Pick the plan, type RESET and press the button. It clears all results, the knockout matches and the placings. It also works on tournament day as a last resort, and it wipes every result, so only the director decides. To fix one wrong result, use Correct on that match.",
    "System admin"
  ],
  [
    "Wrong score was entered",
    "In Admin, Matches, press Correct on that court's card. Change the score and save. Correct the desk copy.",
    "Keyer"
  ],
  [
    "Result entered on the wrong match",
    "Press Correct on the wrong card and choose Scheduled to clear it. Then enter the result on the right card.",
    "Keyer"
  ],
  [
    "A slip is missing",
    "The Matches page flags it at the top, and the blank row on the desk copy shows which. Marshal asks the umpire, who re-writes it from the scoresheet. If nobody recorded it, the director asks both pairs to agree the score.",
    "Checker, marshal"
  ],
  [
    "Slip is unreadable or the system refuses the score",
    "Do not guess. Send the marshal to the umpire. Enter it once confirmed.",
    "Keyer"
  ],
  [
    "A pair does not show for a game",
    "Director rules. Desk enters Forfeited against the absent pair.",
    "Director"
  ],
  [
    "A pair withdraws for the rest of the day",
    "Enter Walkover on each of their remaining matches. Reassign their duties in Admin, Duty Roster.",
    "System admin"
  ],
  [
    "Injury during a game",
    "Enter Retired against the pair that stopped, with the score as played.",
    "Director, keyer"
  ],
  [
    "An umpire or line judge is missing",
    "The marshal grabs any resting pair and the game starts. Fix the roster in the system later only if it matters. Do not delay a game for it.",
    "Marshal"
  ],
  [
    "One game runs long",
    "Let it finish. The next game on that court starts late. If the court is more than one full round behind, move one of its games to a free court (next row).",
    "Director"
  ],
  [
    "One game needs to move court or time",
    "In Admin, Matches, press Move on that match's card. Pick the new court and time. The window warns about clashes. Save, then tell the four players and write the change on the wall copy by hand.",
    "System admin"
  ],
  [
    "A court becomes unusable",
    "Move its remaining games one at a time as above. Court 3 is free at 12:00 pm and 1:30 pm. Anything that cannot fit goes after 3:00 pm.",
    "System admin"
  ],
  [
    "The whole day is running late",
    "Do not re-time the system. Keep playing in order: the round number matters, not the clock. Announce the delay. Push the knockout back by the same amount.",
    "Director"
  ],
  [
    "Wrong plan is showing, or the plan changes late",
    "In Admin, Schedule, use the Match day plan card to switch. Results, courts and officials are kept. Swap the paper on the walls.",
    "System admin"
  ],
  [
    "Too far behind to finish",
    "The hard stop already ends every round robin game at 13 minutes. If the day still slips, the cause is the change-over: call the next pairs to stand by before each stop. A lower target such as 15 needs a change to the system first.",
    "Director"
  ],
  [
    "Internet drops",
    "Keep playing. The checker keeps writing scores on the desk copy and filing slips. Switch the laptop to a phone hotspot. Key in the backlog when it is back.",
    "Desk"
  ],
  [
    "Website is down or will not load",
    "Same as above. The paper desk copy is the record. Work out standings by hand only if it is still down at 3:00 pm.",
    "System admin"
  ],
  [
    "Desk laptop fails",
    "Any admin can sign in on a phone or the system admin's device and carry on.",
    "System admin"
  ],
  [
    "TV is frozen or blank",
    "Reload the page. If the TV's browser struggles, plug a laptop in by HDMI.",
    "System admin"
  ],
  [
    "Two pairs tied for 4th place",
    "The system ranks by wins, then head-to-head. Nothing to do.",
    "None"
  ],
  [
    "Three or more pairs tied",
    "The system uses results among the tied pairs, then points difference, then points scored. If it still cannot split them, it flags an unresolved tie and the director decides.",
    "Director"
  ],
  [
    "A player disputes a result after it is entered",
    "Director checks the filed slip. If it changes, the keyer edits the result. Do this before the bracket is published.",
    "Director"
  ],
  [
    "Bracket published with a wrong result behind it",
    "Fix the result first. Then republish the bracket. If the knockout matches already have a court and time, the system asks for an extra tick and the word REPLACE, and they must be placed again.",
    "System admin"
  ]
]
