import {
  Component,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { thrownMessage } from "./thrownMessage";
import { emitUiEvent } from "../../../core/UiEventLog";


interface Props {

  children:

    ReactNode;

}


interface State {

  /**
   * Whether something below threw. Kept apart from the error itself: a
   * thrown `undefined` left `error` falsy, so the boundary rendered its
   * children again, which threw again.
   */
  failed: boolean;

  error:

    unknown;

}


export default class GenesisErrorBoundary
  extends Component<Props, State> {


  state: State = {

    failed: false,

    error: null,

  };



  static getDerivedStateFromError(

    error: unknown,

  ): State {


    return {

      failed: true,

      error,

    };

  }



  componentDidCatch(

    error: unknown,

    info: ErrorInfo,

  ) {


    console.error(

      "GENESIS CRASH",

      error,

      info,

    );

    const at = (info.componentStack || "").split("\n").map((line) => line.trim()).find(Boolean) || "Genesis";
    emitUiEvent({
      type: "mount_error",
      component: at.slice(0, 80),
      error: (error instanceof Error ? error.message : thrownMessage(error)).slice(0, 200),
      route: `${location.pathname}${location.search}${location.hash}`,
    });

  }



  render() {


    if (this.state.failed) {


      return (

        <div

          style={{

            color:"white",

            background:"black",

            padding:"20px",

            fontSize:"18px",

          }}

        >

          GENESIS CRASH:

          <br />

          {thrownMessage(this.state.error)}

        </div>

      );

    }


    return this.props.children;

  }

}