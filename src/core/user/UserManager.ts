/**
 * ==========================================================
 * LÉLU
 * USER MANAGER
 * ==========================================================
 */

import UserProfileStore
  from "./UserProfileStore";

import type UserProfile
  from "./UserProfile";



type UserProfileListener = (profile: UserProfile) => void;

type UserProfileUpdate =

  Partial<UserProfile>

  &

  {

    preferences?:
      Partial<UserProfile["preferences"]>;

  };





class UserManager {


  private readonly store =
    new UserProfileStore();



  private profile:
    UserProfile | null =
      null;

  private readonly listeners = new Set<UserProfileListener>();





  /**
   * ==========================================================
   * Initialize
   * ==========================================================
   */
  private readyPromise: Promise<void> | null = null;

  public initialize(): Promise<void> {
    if (this.profile) return Promise.resolve();
    if (!this.readyPromise) {
      this.readyPromise = this.loadProfile().finally(() => {
        this.readyPromise = null;
      });
    }
    return this.readyPromise;
  }

  /** Wait for profile hydration without starting a second IndexedDB open. */
  public ready(): Promise<void> {
    return this.profile ? Promise.resolve() : this.initialize();
  }

  private async loadProfile():

    Promise<void> {


    this.profile =

      await this.store.get();





    if (

      this.profile

    ) {


      return;

    }





    const now =

      Date.now();





    this.profile =

    {

      id:

        "primary-user",



      name:

        "",



      preferences:

      {

        communicationStyle:

          "",


        favoriteColors:

          [],


        interests:

          [],


        learningStyle:

          "",


        responsePreferences:

          [],

      },



      goals:

        [],



      skills:

        [],



      projects:

        [],



      relationships:

        [],



      values:

        [],



      currentFocus:

        [],



      experiences:

        [],



      createdAt:

        now,



      updatedAt:

        now,

    };





    await this.store.save(

      this.profile,

    );

  }





  /**
   * ==========================================================
   * Get Profile
   * ==========================================================
   */
  public get():

    UserProfile | null {


    return this.profile;

  }


  public subscribe(listener: UserProfileListener): () => void {
    this.listeners.add(listener);
    if (this.profile) listener(this.profile);
    return () => this.listeners.delete(listener);
  }


  public async mergeRemote(profile: UserProfile): Promise<void> {
    if (!this.profile || profile.updatedAt > this.profile.updatedAt) {
      this.profile = profile;
      await this.store.save(profile);
      for (const listener of this.listeners) listener(profile);
    }
  }





  /**
   * ==========================================================
   * Update Profile
   * ==========================================================
   */
  public async update(

    updates:
      UserProfileUpdate,

  ):
    Promise<void> {


    if (

      !this.profile

    ) {


      await this.initialize();

    }





    if (

      !this.profile

    ) {


      return;

    }





    this.profile =

    {

      ...this.profile,


      ...updates,



      preferences:

      {

        ...this.profile.preferences,


        ...(updates.preferences ?? {}),

      },



      updatedAt:

        Date.now(),

    };





    await this.store.save(

      this.profile,

    );

    for (const listener of this.listeners) listener(this.profile);

  }





  /**
   * ==========================================================
   * Learn From Memory
   * ==========================================================
   */
  public async learn(

    category:
      string,


    value:
      string,

  ):
    Promise<void> {


    if (

      !this.profile

    ) {


      await this.initialize();

    }





    switch(category) {


      case "identity":


        await this.setName(

          value

            .replace(

              /call me/i,

              "",

            )

            .trim(),

        );


        break;





      case "preference":


        await this.learnPreference(

          value,

        );


        break;





      case "goal":


        await this.addUnique(

          "goals",

          value,

        );


        break;





      case "skill":


        await this.addUnique(

          "skills",

          value,

        );


        break;





      case "project":


        await this.addUnique(

          "projects",

          value,

        );


        break;

    }

  }





  /**
   * ==========================================================
   * Learn Preferences
   * ==========================================================
   */
  private async learnPreference(

    value:
      string,

  ):
    Promise<void> {


    if (

      !this.profile

    ) {


      return;

    }





    const colors =

      value.match(

        /blue|red|green|black|white|purple|orange|yellow/gi,

      ) ?? [];





    const interests =

      this.profile.preferences.interests;





    const favoriteColors =

      this.profile.preferences.favoriteColors;





    await this.update({

      preferences:

      {

        favoriteColors:

          [

            ...favoriteColors,

            ...colors.map(

              color =>

                color.toLowerCase(),

            ),

          ],



        interests:

          /like|love|prefer/i.test(value)

            ? [

                ...interests,

                value,

              ]

            : interests,

      },

    });

  }





  /**
   * ==========================================================
   * Add Unique
   * ==========================================================
   */
  private async addUnique(

    field:

      "goals"

      | "skills"

      | "projects",


    value:
      string,

  ):
    Promise<void> {


    if (

      !this.profile

    ) {


      return;

    }





    const current =

      this.profile[field];





    if (

      current.includes(value)

    ) {


      return;

    }





    await this.update({

      [field]:

      [

        ...current,

        value,

      ],

    });

  }





  /**
   * ==========================================================
   * AI Context
   * ==========================================================
   */
  public context():

    string {


    if (

      !this.profile

    ) {


      return "";

    }





    return `

## User Profile

Name:
${this.profile.name || "Unknown"}

Favorite Colors:
${this.profile.preferences.favoriteColors.join(", ") || "Unknown"}

Interests:
${this.profile.preferences.interests.join(", ") || "None"}

Goals:
${this.profile.goals.join(", ") || "None"}

Skills:
${this.profile.skills.join(", ") || "None"}

Projects:
${this.profile.projects.join(", ") || "None"}

`;

  }





  /**
   * ==========================================================
   * Set Name
   * ==========================================================
   */
  public async setName(

    name:
      string,

  ):
    Promise<void> {


    await this.update({

      name,

    });

  }





  /**
   * ==========================================================
   * Reset
   * ==========================================================
   */
  public async reset():

    Promise<void> {


    await this.store.clear();



    this.profile =

      null;

  }

}


export default UserManager;