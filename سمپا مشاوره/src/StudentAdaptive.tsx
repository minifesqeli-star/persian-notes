import {createContext,useContext,type ReactNode} from "react";
/** Presentation only: service permissions and route decisions stay in Desk.
 * One student workspace is reused at every width, with actual window geometry
 * selecting the rail/list-detail arrangement. Other roles retain their UI. */
const StudentLayout=createContext({student:false,wide:false,desktop:false});
export function StudentLayoutProvider({student,wide,desktop=false,children}:{student:boolean;wide:boolean;desktop?:boolean;children:ReactNode}){
 return <StudentLayout.Provider value={{student,wide,desktop}}>{children}</StudentLayout.Provider>;
}
export const useStudentLayout=()=>useContext(StudentLayout);
